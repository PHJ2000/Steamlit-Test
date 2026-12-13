import test from "node:test";
import assert from "node:assert/strict";
import { operations, encode, limits, InputError, label } from "../web/core/types";
import type { Data, Op, Measure, Sheet } from "../web/core/types";
import { aggregate, decimalUnits, display, project, chart, select } from "../web/core/math";
import { validate, parse, profiles, checkData } from "../web/core/validation";
import { csv, tableCsv, safeCell } from "../web/core/csv";
import { examples } from "../web/core/examples";
import { auto, suggested } from "../web/core/edit";
const { data: doc } = examples.shop;
const bad = (fn: () => unknown) => assert.throws(fn, InputError);
const column = (values: string[]) => ({ columns: ["금액"], rows: values.map((x) => [x]) });
test("all six operations treat missing values, signs and decimal halves consistently", () => {
  const d = column([" -0.5 ", "+1.25", "0.0000", "", " ", "-0.5"]);
  const m = (op: Op, places = 2): Measure => ({
    ...suggested(d, op),
    places: ["count", "unique"].includes(op) ? 0 : places,
  });
  const values = Object.keys(operations).map((k) => display(aggregate(d, m(k as Op)), m(k as Op)));
  assert.deepEqual(values, ["6", "0.25", "0.06", "-0.50", "1.25", "4"]);
  for (const v of ["1.005", "-1.005", "0.005", "-0.005", "-0.0001"]) {
    const r = display(aggregate(column([v]), m("sum")), m("sum"));
    assert.equal(
      r,
      (
        {
          "1.005": "1.01",
          "-1.005": "-1.01",
          "0.005": "0.01",
          "-0.005": "-0.01",
          "-0.0001": "0.00",
        } as Record<string, string>
      )[v],
    );
  }
  assert.equal(display(aggregate(column(["", " "]), m("sum")), m("sum")), "—");
  assert.equal(display(aggregate(column(["0"]), m("sum")), m("sum")), "0.00");
  assert.equal(decimalUnits("9999999999.9999"), 99999999999999n);
  assert.equal(decimalUnits(" \t "), null);
  for (const v of [
    "1,232",
    "0x01",
    "-2.",
    "01",
    ".5",
    "012.0",
    "1e5",
    "1.23456",
    "10000000000",
    "NaN",
    "Infinity",
    "12\n",
    "０",
  ])
    bad(() => decimalUnits(v));
});
test("5000-row exact sum does not lose the smallest decimal", () => {
  const d = column(Array(5000).fill("9999999999.9999"));
  const m = { ...suggested(d, "sum"), places: 4 };
  assert.equal(display(aggregate(d, m), m), "49,999,999,999,999.5000");
});
test("CSV retains tabs, doubled quotes, multiline fields, BOM and trailing empties", () => {
  const raw = '\ufeff이름;본문;금액\r\n"여름;가을";"시작\r\n""끝""";\r\n서울;메모;0\r\n';
  const { data, delimiter } = csv(raw);
  assert.equal(delimiter, "semicolon");
  assert.deepEqual(data, {
    columns: ["이름", "본문", "금액"],
    rows: [
      ["여름;가을", '시작\n"끝"', ""],
      ["서울", "메모", "0"],
    ],
  });
  assert.deepEqual(csv(tableCsv(data)).data, data);
  assert.equal(csv("열1\t열2\nA\t1").delimiter, "tab");
  assert.equal(csv("지역\n경기\n서울").data.rows.length, 2);
  assert.equal(csv("X,Y,Z\n1,,").data.rows[0][2], "");
  assert.deepEqual(csv('한열\n""').data.rows, [[""]]);
});
test("ambiguous delimiters, invalid quote endings, limits and repeated headers are actionable", () => {
  for (const s of [
    "",
    "x,y",
    "x,y\n1",
    "x,y\n1,2\n\n",
    'x,y\n"line,4',
    "x,x\n1,2",
    'x,y\n"ab"c,3',
    "a,b;c\n1,2;z",
    " a,b\nx,y",
    "x,y\nA,\u0000",
    "x,y\n1," + "y".repeat(limits.cell + 1),
  ]) {
    bad(() => csv(s));
  }
  bad(() => csv("x\n" + "A\n".repeat(5001)));
  bad(() => csv("x\n" + "가".repeat(800000)));
  bad(() => checkData({ columns: ["한", "한".normalize("NFD")], rows: [] }));
  bad(() => checkData({ columns: Array.from({ length: 25 }, (_, i) => String(i)), rows: [] }));
  bad(() =>
    checkData({
      columns: Array.from({ length: 24 }, (_, i) => String(i)),
      rows: Array(2501).fill(Array(24).fill("")),
    }),
  );
  assert.equal(csv("a,b;c\n1,2;z", "comma").data.columns.length, 2);
});
test("spreadsheet guard also covers headers and leading space while preserving signed decimals", () => {
  for (const s of ["=1+2", " =1", "＋A", "＠hi", "\n+2", "\t0", "-name", "@tag"])
    assert.equal(safeCell(s), "'" + s);
  for (const s of ["-120.42", "+7.0", "004", "normal"]) assert.equal(safeCell(s), s);
  const out = tableCsv({ columns: ["=제목"], rows: [["=1+2"]] });
  assert.equal(out, '\ufeff"\'=제목"\r\n"\'=1+2"\r\n');
});
test("chart rankings compare exact values, preserve original tie order and omit empty groups", () => {
  const d = {
    columns: ["type", "amount"],
    rows: [
      ["서울", "1.1"],
      ["제주", "1.2"],
      ["경기", "1.2"],
      ["기타", ""],
    ],
  };
  const b = doc.blocks[1];
  if (b.kind !== "chart") throw Error();
  const series = chart(d, {
    ...b,
    category: "type",
    measure: { ...b.measure, field: "amount" },
    order: "desc",
    limit: 2,
  });
  assert.deepEqual(series, {
    points: [
      { key: "제주", scaled: "1", display: "1권" },
      { key: "경기", scaled: "1", display: "1권" },
    ],
    total: 4,
    missing: 1,
  });
  assert.equal(new Set(["전체", "", "빈 값", "값 · 빈 값"].map(label)).size, 4);
  assert.equal(select(d, new Map([["type", "기타"]])).rows.length, 1);
});
test("schema rejects forged fields, impossible operations and repeated JSON property names", () => {
  const data = encode(doc);
  assert.deepEqual(parse("\ufeff" + data), doc);
  for (const s of [
    data.replace('"format"', '"format":"other","format"'),
    data.replace('"theme"', String.raw`"th\u0065me":"other","theme"`),
    data.replace('"iris"', '"__proto__"'),
    data.replace('"b2"', '"b1"'),
    data.replace('"sum"', '"sql"'),
    data.replace('"b1"', '"bad"'),
    data.replace('"지점","분야"', '"분야","분야"'),
    data.replace('"wide":true', '"wide":"true"'),
    data.replace('"판매량"', '"\\u202e"'),
    data.replace('"places":0', '"places":true'),
    data.replace('"places":0', '"places":7'),
    data.replace('"filters":', '"bad":true,"filters":'),
    data.replace('"columns":', '"__proto__":{},"columns":'),
    data.slice(0, -10),
    data.padEnd(limits.json + 1),
    "null",
    "[]",
  ])
    bad(() => parse(s));
});
test("text-only documents carry no rows and count-only output cannot leak cells", () => {
  const count = doc.blocks[0];
  if (count.kind !== "metrics") throw Error();
  const base: Sheet = { ...doc, filters: [], blocks: [{ ...count, items: [suggested(doc.data, "count")] }] };
  const projected = project(base, new Map());
  assert.equal(validate(projected, true).data.rows.length, 42);
  assert.ok(projected.data.rows.every((r) => r.length === 0));
  assert.deepEqual(projected.data.columns, []);
  assert.deepEqual(project({ ...base, blocks: [] }, new Map()).data, { columns: [], rows: [] });
  bad(() => validate(base, true));
  const a = auto(column(["1", "", "2"]), "예제");
  const sliced = project(a, new Map([["금액", ""]]));
  assert.ok(validate(sliced, true));
});
test("shape checks allow arbitrary literal column names without changing objects", () => {
  const sample: Data = { columns: ["__proto__", "constructor", "hasOwnProperty"], rows: [["X", "0", "1"]] };
  const d = auto(sample, "</script> & <>");
  assert.equal(profiles(sample).get("constructor")!.numeric, true);
  assert.deepEqual(parse(encode(d)), d);
  assert.equal(({} as Record<string, unknown>)["X"], undefined);
});
