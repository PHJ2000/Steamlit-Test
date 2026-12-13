export const themes = {
  iris: { name: "제비꽃", light: "#5540ce", dark: "#b7abff" },
  sea: { name: "청록", light: "#006e68", dark: "#61d8bf" },
  berry: { name: "라즈베리", light: "#b13462", dark: "#ff99bb" },
  blue: { name: "바다", light: "#1668b4", dark: "#85caff" },
  amber: { name: "호박", light: "#a45507", dark: "#ffbf75" },
  ink: { name: "먹", light: "#303846", dark: "#c5d4ea" },
};
export type Theme = keyof typeof themes;
export type Page = {
  title: string;
  kicker: string;
  description: string;
  footer: string;
  theme: Theme;
  mode: "light" | "dark";
  wide: boolean;
};
export const operations = {
  count: "행 수",
  sum: "합계",
  mean: "평균",
  min: "최솟값",
  max: "최댓값",
  unique: "고유값 수",
};
export type Op = keyof typeof operations;
export type Measure = { label: string; op: Op; field: string; unit: string; places: number };
export type Division = { id: string; kind: "divider" };
export type Copy = { id: string; kind: "header" | "body" | "notice"; text: string };
export type Chart = {
  id: string;
  kind: "chart";
  title: string;
  measure: Measure;
  category: string;
  style: "bar" | "line";
  order: "source" | "asc" | "desc";
  limit: number;
};
export type Table = {
  id: string;
  kind: "table";
  title: string;
  columns: string[];
  size: number;
  download: boolean;
};
export type Metrics = { id: string; kind: "metrics"; items: Measure[] };
export type Block = Copy | Chart | Metrics | Table | Division;
export type Kind = Block["kind"];
export type Rows = string[][];
export type Data = { columns: string[]; rows: Rows };
export type Sheet = { format: "charim/1"; page: Page; data: Data; filters: string[]; blocks: Block[] };
export type Choices = ReadonlyMap<string, string>;
export type Focus = "page" | "filters" | string;
export const names: Record<Kind, string> = {
  metrics: "지표",
  chart: "차트",
  table: "표",
  header: "소제목",
  body: "본문",
  notice: "강조 문장",
  divider: "구분선",
};
export const limits = {
  columns: 24,
  rows: 5000,
  cells: 60000,
  cell: 1024,
  json: 4 * 1024 * 1024,
  csv: 2 * 1024 * 1024,
  blocks: 24,
  options: 120,
  history: 40,
};
export const counted = (op: Op) => op === "count" || op === "unique";
export const isData = (kind: Kind) => ["metrics", "chart", "table"].includes(kind);
export const needsRows = (doc: Sheet) => doc.filters.length > 0 || doc.blocks.some((b) => isData(b.kind));
export const numberPattern = /^[+-]?(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,4})?$/;
export const strip = (s: string) => s.replace(/^[ \t]+|[ \t]+$/g, "");
export const nfmt = (v: number) => v.toLocaleString("en-US");
export const label = (s: string) =>
  s === "" ? "빈 값" : s === "빈 값" || s === "전체" || s.startsWith("값 · ") ? "값 · " + s : s;
export const colors = (p: Page) => themes[p.theme][p.mode];
export const fmtOp = (m: Measure) => (m.op === "count" ? operations[m.op] : m.field + " " + operations[m.op]);
export function usedColumns(doc: Sheet) {
  const used = new Set(doc.filters);
  for (const b of doc.blocks) {
    if (b.kind === "metrics") for (const m of b.items) used.add(m.field);
    if (b.kind === "chart") {
      used.add(b.category);
      used.add(b.measure.field);
    }
    if (b.kind === "table") for (const field of b.columns) used.add(field);
  }
  return doc.data.columns.filter((k) => used.has(k));
}
export const width = (s: string) => Array.from(s).length;
export const bytes = (s: string) => new TextEncoder().encode(s).length;
export class InputError extends Error {}
export function expect(ok: unknown, message: string): asserts ok {
  if (!ok) throw new InputError(message);
}
export const message = (e: unknown) =>
  e instanceof Error ? e.message : "작업을 마치지 못했습니다. 입력을 확인하세요.";
export const encode = (doc: Sheet) => JSON.stringify(doc) + "\n";
export function utf8(data: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    throw new InputError("UTF-8로 저장한 텍스트 파일을 선택하세요.");
  }
}
