import type { Block, Sheet, Data, Measure, Op, Kind } from "./types";
import { limits, expect, isData, operations, counted, usedColumns } from "./types";
import { columnsOf, validate } from "./validation";
import { blank } from "./examples";

export type Frame = { doc: Sheet; focus: string };
export type History = { current: Frame; past: Frame[]; future: Frame[]; batch: string; at: number };
export function create(doc: Sheet, focus = "page"): History {
  return { current: { doc, focus }, past: [], future: [], batch: "", at: 0 };
}
export function jump(h: History, focus: string): History {
  return { ...h, current: { doc: h.current.doc, focus }, batch: "" };
}
export function patch(
  h: History,
  doc: Sheet,
  focus = h.current.focus,
  batch = "",
  time = Date.now(),
): History {
  if (doc === h.current.doc) return jump(h, focus);
  // A dataset replacement is a new editing session. Old rows don't remain in
  // the undo stack after the import dialog has confirmed the replacement.
  if (doc.data !== h.current.doc.data) return create(doc, focus);
  const merge = batch && h.batch === batch && time >= h.at && time - h.at < 1250;
  return {
    current: { doc, focus },
    past: merge ? h.past : [...h.past, h.current].slice(-limits.history),
    future: [],
    batch,
    at: time,
  };
}
export function undo(h: History, redo = false): History {
  const from = redo ? h.future : h.past;
  if (!from.length) return h;
  const to = [...(redo ? h.past : h.future), h.current];
  const rest = from.slice(0, -1);
  return { ...h, current: from.at(-1)!, past: redo ? to : rest, future: redo ? rest : to, batch: "" };
}
export function nextId(doc: Sheet) {
  const used = new Set(doc.blocks.map((x) => x.id));
  let i = 1;
  while (used.has("b" + i)) i++;
  return "b" + i;
}
export function move(doc: Sheet, key: string, to: number): Sheet {
  const blocks = [...doc.blocks],
    i = blocks.findIndex((b) => b.id === key);
  if (i < 0 || to < 0 || to >= blocks.length || i === to) return doc;
  blocks.splice(to, 0, ...blocks.splice(i, 1));
  return { ...doc, blocks };
}
export function replace(doc: Sheet, block: Block) {
  expect(
    doc.blocks.some((b) => b.id === block.id),
    "블록을 선택하세요.",
  );
  return { ...doc, blocks: doc.blocks.map((b) => (b.id === block.id ? block : b)) };
}
function cut(s: string, n: number) {
  return Array.from(s).slice(0, n).join("");
}
function decimals(data: Data, field: string) {
  const i = data.columns.indexOf(field);
  return data.rows.some((r) => r[i]?.includes(".")) ? 2 : 0;
}
export function suggested(data: Data, op?: Op, key?: string): Measure {
  const { info, numbers } = columnsOf(data);
  const actual = numbers.filter((k) => info.get(k)!.missing < data.rows.length);
  op = op ?? (actual.length ? "sum" : "count");
  const field =
    op === "count" ? "" : (key ?? (op === "unique" ? data.columns[0] : (actual[0] ?? numbers[0])));
  const label = field ? cut(field, 32) + " " + operations[op] : operations.count;
  return { field, op, label, unit: "", places: counted(op) ? 0 : op === "mean" ? 2 : decimals(data, field) };
}
export function make(doc: Sheet, kind: Kind): Block {
  const data = doc.data;
  const id = nextId(doc);
  if (isData(kind)) expect(data.rows.length, "먼저 CSV 데이터를 가져오세요.");
  switch (kind) {
    case "header":
      return { kind, id, text: "새 소제목" };
    case "body":
      return { kind, id, text: "이곳에 본문을 작성하세요." };
    case "notice":
      return { kind, id, text: "꼭 알아야 할 내용을 적어 주세요." };
    case "divider":
      return { kind, id };
    case "metrics":
      return { kind, id, items: [suggested(data)] };
    case "table":
      expect(data.columns.length, "표에 사용할 열이 없습니다.");
      return { kind, id, columns: data.columns.slice(0, 6), title: "세부 내역", size: 10, download: false };
    case "chart": {
      const { groups, info } = columnsOf(data);
      const category = groups.find((k) => !info.get(k)!.numeric && info.get(k)!.distinct > 1) ?? groups[0];
      expect(category, "차트에는 60자 이내의 한 줄로 된 범주 열이 필요합니다.");
      const measure = suggested(data);
      return {
        kind,
        id,
        title: cut(category + "별 " + measure.label, 96),
        category,
        measure,
        style: "bar",
        order: "source",
        limit: 12,
      };
    }
  }
}
export function add(doc: Sheet, after: string, value: Kind | Block): Frame {
  expect(doc.blocks.length < limits.blocks, "한 문서에는 최대 24개 블록까지 넣을 수 있습니다.");
  const b = typeof value === "string" ? make(doc, value) : { ...value, id: nextId(doc) };
  const pos = doc.blocks.findIndex((k) => k.id === after);
  const blocks = [...doc.blocks];
  blocks.splice(pos < 0 ? blocks.length : pos + 1, 0, b);
  return { doc: { ...doc, blocks }, focus: b.id };
}
export function remove(doc: Sheet, id: string): Frame {
  const i = doc.blocks.findIndex((b) => b.id === id);
  expect(i >= 0, "삭제할 블록을 선택하세요.");
  const blocks = doc.blocks.filter((b) => b.id !== id);
  return { doc: { ...doc, blocks }, focus: blocks[Math.min(i, blocks.length - 1)]?.id ?? "page" };
}
export function auto(data: Data, title: string): Sheet {
  let doc = blank();
  doc.data = data;
  doc.page.title = cut(title.trim() || "새 데이터 보고서", 96);
  const { numbers, groups, filters, info } = columnsOf(data);
  const keys = filters.filter((k) => !info.get(k)!.numeric && info.get(k)!.distinct > 1);
  doc.filters = keys.slice(0, 1);
  const fields = numbers.filter((k) => info.get(k)!.missing < data.rows.length).slice(0, 2);
  const items: Measure[] = [suggested(data, "count"), ...fields.map((k) => suggested(data, "sum", k))];
  doc.blocks = [{ kind: "metrics", id: "b1", items }];
  if (groups.length) doc = add(doc, "b1", "chart").doc;
  if (data.columns.length) doc = add(doc, "page", "table").doc;
  return validate(doc);
}
export function remap(doc: Sheet, data: Data, mapping: ReadonlyMap<string, string>): Sheet {
  const needed = usedColumns(doc);
  function field(name: string) {
    if (!name) return "";
    const key = mapping.get(name);
    expect(key && data.columns.includes(key), "필요한 열을 모두 연결하세요.");
    return key;
  }
  expect(new Set(needed.map(field)).size === needed.length, "하나의 새 열을 여러 이름에 연결할 수 없습니다.");
  const translate = (m: Measure): Measure => ({ ...m, field: field(m.field) });
  const blocks = doc.blocks.map((b) => {
    if (b.kind === "metrics") return { ...b, items: b.items.map(translate) };
    if (b.kind === "chart") return { ...b, category: field(b.category), measure: translate(b.measure) };
    if (b.kind === "table") return { ...b, columns: b.columns.map(field) };
    return b;
  });
  return validate({ ...doc, data, filters: doc.filters.map(field), blocks });
}
export function detach(doc: Sheet): Sheet {
  return {
    ...doc,
    data: { columns: [], rows: [] },
    filters: [],
    blocks: doc.blocks.filter((b) => !isData(b.kind)),
  };
}
