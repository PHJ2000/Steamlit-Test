import assert from "node:assert/strict";
import test from "node:test";
import {
  auto,
  remap,
  create,
  add,
  patch,
  undo,
  jump,
  detach,
  move,
  remove,
  replace,
  make,
} from "../web/core/edit";
import { examples, blank } from "../web/core/examples";
import { project } from "../web/core/math";
import { validate, parse } from "../web/core/validation";
import { encode } from "../web/core/types";
import type { Kind } from "../web/core/types";
const book = examples.shop.data;
test("insertion, duplication, moving and removal leave unique ordered IDs", () => {
  let d = blank();
  for (const k of ["header", "notice", "body", "divider"] as Kind[]) d = add(d, "page", k).doc;
  for (const k of ["metrics", "table", "chart"] as Kind[]) assert.throws(() => add(d, "page", k));
  d = add(d, "b1", d.blocks[0]).doc;
  assert.deepEqual(
    d.blocks.map((b) => b.id),
    ["b1", "b5", "b2", "b3", "b4"],
  );
  d = move(d, "b4", 0);
  assert.equal(d.blocks[0].kind, "divider");
  assert.equal(remove(d, "b4").focus, "b1");
  assert.equal(move(d, "b4", -1), d);
  assert.equal(move(d, "b1", 99), d);
  assert.equal(validate(d), d);
  while (d.blocks.length < 24) d = add(d, "page", "divider").doc;
  assert.throws(() => add(d, "b1", "body"));
  assert.throws(() => replace(blank(), d.blocks[0]));
});
test("all seven kinds are valid, including count-only and long-text inputs", () => {
  for (const kind of ["metrics", "table", "chart", "body", "notice", "header", "divider"] as Kind[])
    assert.doesNotThrow(() => validate(add(book, "b1", kind).doc));
  const d = auto({ columns: ["구분"], rows: [["한 줄\n두 줄"], ["긴".repeat(61)]] }, "메모");
  assert.equal(
    d.blocks.some((b) => b.kind === "chart"),
    false,
  );
  assert.throws(() => make(d, "chart"));
  assert.equal(d.filters.length, 0);
  assert.equal(make(d, "metrics").kind, "metrics");
});
test("undo/redo coalesces typing and branches, discards only the oldest changes", () => {
  const title = (n: number) => ({ ...book, page: { ...book.page, title: "제목 " + n } });
  let h = create(book);
  for (let i = 1; i <= 3; i++) h = patch(h, title(i), "page", "typing", i * 500);
  assert.equal(h.past.length, 1);
  h = patch(h, title(4), "page", "typing", 10000);
  assert.equal(h.past.length, 2);
  assert.deepEqual(undo(h).current.doc, title(3));
  h = jump(h, "b1");
  h = patch(h, title(5), "page", "typing", 10001);
  assert.equal(undo(h).current.focus, "b1");
  assert.equal(undo(undo(h), true).current.doc, h.current.doc);
  h = undo(h);
  h = patch(h, title(6));
  assert.equal(h.future.length, 0);
  for (let i = 10; i < 90; i++) h = patch(h, title(i));
  assert.equal(h.past.length, 40);
  for (let i = 0; i < 42; i++) h = undo(h);
  assert.deepEqual(h.current.doc, title(49));
});
test("mapped refresh resets history and preserves the design, including column order", () => {
  const d = auto(
    {
      columns: ["요일", "가격"],
      rows: [
        ["월", "11"],
        ["화", "2"],
      ],
    },
    "기록",
  );
  const raw = {
    columns: ["금액", "날짜", "번호"],
    rows: [
      ["33", "수", "001"],
      ["10", "목", "101"],
    ],
  };
  const updated = remap(
    d,
    raw,
    new Map([
      ["요일", "날짜"],
      ["가격", "금액"],
    ]),
  );
  assert.deepEqual(updated.page, d.page);
  assert.deepEqual(updated.filters, ["날짜"]);
  assert.deepEqual(project(updated, new Map()).data.columns, ["금액", "날짜"]);
  const t = updated.blocks.at(-1)!;
  assert.deepEqual(t.kind === "table" && t.columns, ["날짜", "금액"]);
  const history = patch(patch(create(book), { ...book, filters: [] }), updated);
  assert.equal(history.past.length, 0);
  assert.equal(undo(history).current.doc, updated);
  assert.throws(() =>
    remap(
      d,
      raw,
      new Map([
        ["요일", "금액"],
        ["가격", "금액"],
      ]),
    ),
  );
  assert.throws(() =>
    remap(
      d,
      raw,
      new Map([
        ["요일", "금액"],
        ["가격", "날짜"],
      ]),
    ),
  );
  assert.throws(() => remap(d, raw, new Map()));
});
test("removing a dataset also drops every data reference and does not affect text blocks", () => {
  const d = detach(book);
  assert.deepEqual(d.data, { columns: [], rows: [] });
  assert.deepEqual(
    d.blocks.map((b) => b.kind),
    ["notice"],
  );
  assert.deepEqual(d.filters, []);
  assert.deepEqual(parse(encode(d), true), d);
});
