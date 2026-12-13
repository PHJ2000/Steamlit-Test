import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { summary } from "../web/core/math";
import { validate } from "../web/core/validation";
import { examples } from "../web/core/examples";
import { tableCsv } from "../web/core/csv";
import type { Measure, Op, Sheet } from "../web/core/types";
import { counted } from "../web/core/types";

test("generated Python apps agree on filters, decimals, ordering, CSV and omission rules", (t) => {
  const ops: Op[] = ["sum", "mean", "min", "max", "count", "unique"];
  let r = 45821;
  const sample = (n: number) => {
    r = (Math.imul(1664525, r) + 1013904223) >>> 0;
    return r % n;
  };
  const size = Number(process.env.CHARIM_VARIANTS || 220);
  const group = ["서울", "부산", "대구", "빈 값", "전체", "😀", "제주", "", "값 · 전체"];
  const input = [];
  let total = 0;
  for (let i = 0; i < size; i++) {
    const rows = Array.from({ length: sample(81) + 3 }, () => {
      const amount = (sample(5000000) - 2500000) / 10000;
      return [
        group[sample(group.length)],
        sample(5) ? amount.toFixed(4) : "",
        String(sample(3)),
        ["@A", "-0.1", '"텍스트"', ",\n한글"][sample(4)],
      ];
    });
    total += rows.length;
    const make = (op: Op): Measure => ({
      label: "측정",
      op,
      field: op === "count" ? "" : op === "unique" ? "지역" : "값",
      unit: "점",
      places: counted(op) ? 0 : sample(5),
    });
    const doc: Sheet = {
      format: "charim/1",
      page: examples.shop.data.page,
      filters: ["지역", "차수"],
      data: { columns: ["지역", "값", "차수", "메모"], rows },
      blocks: [
        { id: "b1", kind: "metrics", items: ops.slice(0, 4).map(make) },
        { id: "b2", kind: "metrics", items: ops.slice(4).map(make) },
        {
          id: "b3",
          kind: "chart",
          measure: make(ops[i % ops.length]),
          style: i % 2 ? "line" : "bar",
          title: "실습",
          category: "지역",
          order: (["source", "asc", "desc"] as const)[sample(3)],
          limit: 2 + sample(8),
        },
        { id: "b4", kind: "table", columns: ["메모"], size: 10, download: true, title: "참고" },
      ],
    };
    const filters = new Map<string, string>();
    if (i % 2) filters.set("지역", rows[sample(rows.length)][0]);
    if (i % 3) filters.set("차수", rows[sample(rows.length)][2]);
    input.push([validate(doc, true), Object.fromEntries(filters)]);
  }
  const py = spawnSync(
    process.env.PYTHON || "python3",
    [
      "-c",
      [
        "import json,sys,charim as c",
        "for doc,filters in json.load(sys.stdin):",
        "    c.validate(doc,public=True)",
        '    csv=c.csv_table(doc["data"]["columns"],doc["data"]["rows"]).decode()',
        "    print(json.dumps([c.summary(doc,filters),csv],ensure_ascii=False))",
      ].join("\n"),
    ],
    { input: JSON.stringify(input), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  assert.equal(py.status, 0, py.stderr);
  const out = py.stdout.trimEnd().split("\n");
  assert.equal(out.length, size);
  for (let i = 0; i < size; i++) {
    const [doc, filters] = input[i] as [Sheet, Record<string, string>];
    const [s, raw] = JSON.parse(out[i]);
    assert.equal(tableCsv(doc.data), raw);
    assert.deepEqual(summary(doc, new Map(Object.entries(filters))), s, "case " + i);
  }
  t.diagnostic(size + " reports, " + total + " rows");
});
