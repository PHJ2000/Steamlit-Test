import { strip, numberPattern, expect, label, needsRows, usedColumns } from "./types";
import type { Sheet, Data, Measure, Choices, Chart } from "./types";

export type Decimal = { units: bigint; divisor: bigint };
export type Point = { key: string; display: string; scaled: string };
export type Series = { total: number; missing: number; points: Point[] };
const scale = 10000n;
export function decimalUnits(value: string) {
  const s = strip(value);
  if (!s) return null;
  expect(numberPattern.test(s), "숫자 열에 일반 텍스트가 있습니다.");
  const [whole, part = ""] = s.replace(/^[-+]/, "").split(".");
  return (s.startsWith("-") ? -1n : 1n) * (BigInt(whole) * scale + BigInt(part.padEnd(4, "0")));
}
export function aggregate({ rows, columns }: Data, m: Measure): Decimal | null {
  if (m.op === "count") return { units: BigInt(rows.length) * scale, divisor: 1n };
  const i = columns.indexOf(m.field);
  if (m.op === "unique") {
    const keys = new Set(rows.map((r) => r[i]).filter(strip));
    return { units: BigInt(keys.size) * scale, divisor: 1n };
  }
  let sum = 0n,
    count = 0n;
  for (const row of rows) {
    const v = decimalUnits(row[i]);
    if (v === null) continue;
    if (m.op === "min") sum = count === 0n || v < sum ? v : sum;
    else if (m.op === "max") sum = count === 0n || v > sum ? v : sum;
    else sum += v;
    count++;
  }
  return count ? { units: sum, divisor: m.op === "mean" ? count : 1n } : null;
}
export function rounded({ units, divisor }: Decimal, places: number) {
  const den = divisor * 10n ** BigInt(4 - places);
  const abs = units < 0n ? -units : units;
  return (units < 0n ? -1n : 1n) * ((2n * abs + den) / (2n * den));
}
export function display(value: Decimal | null, m: Measure) {
  if (!value) return "—";
  const n = rounded(value, m.places);
  const abs = n < 0n ? -n : n,
    div = 10n ** BigInt(m.places);
  return (
    (n < 0n ? "-" : "") +
    (abs / div).toLocaleString("en-US") +
    (m.places ? "." + String(abs % div).padStart(m.places, "0") : "") +
    m.unit
  );
}
export function filterValues(data: Data, key: string) {
  const i = data.columns.indexOf(key);
  return [...new Set(data.rows.map((row) => row[i]))];
}
export function select(data: Data, filters: Choices): Data {
  if (!filters.size) return data;
  const pairs = [...filters].map(([k, v]) => [data.columns.indexOf(k), v] as const);
  return {
    columns: data.columns,
    rows: data.rows.filter((row) => pairs.every(([i, value]) => row[i] === value)),
  };
}
export function keepColumns(data: Data, columns: string[]): Data {
  const indices = columns.map((name) => data.columns.indexOf(name));
  expect(
    indices.every((i) => i >= 0),
    "필요한 열을 모두 선택하세요.",
  );
  return { columns, rows: data.rows.map((r) => indices.map((i) => r[i])) };
}
export function project(doc: Sheet, chosen: Choices): Sheet {
  const data = needsRows(doc)
    ? keepColumns(select(doc.data, chosen), usedColumns(doc))
    : { columns: [], rows: [] };
  return { ...doc, data };
}
export function chart(data: Data, b: Chart): Series {
  const i = data.columns.indexOf(b.category);
  const m = b.measure;
  const groups = new Map<string, string[][]>();
  for (const row of data.rows) {
    const v = row[i];
    if (!groups.has(v)) groups.set(v, []);
    groups.get(v)!.push(row);
  }
  const entries: { key: string; value: Decimal }[] = [];
  for (const [key, rows] of groups) {
    const value = aggregate({ columns: data.columns, rows }, m);
    if (value) entries.push({ key: label(key), value });
  }
  if (b.order !== "source") {
    const sign = b.order === "asc" ? 1 : -1;
    entries.sort(({ value: a }, { value: z }) => sign * Number(a.units * z.divisor - z.units * a.divisor));
  }
  return {
    total: groups.size,
    missing: groups.size - entries.length,
    points: entries.slice(0, b.limit).map(({ key, value }) => ({
      key,
      display: display(value, m),
      scaled: String(rounded(value, m.places)),
    })),
  };
}
export function summary(doc: Sheet, chosen: Choices) {
  const data = select(doc.data, chosen);
  const blocks: Record<string, unknown> = {};
  for (const b of doc.blocks) {
    if (b.kind === "metrics") blocks[b.id] = b.items.map((m) => display(aggregate(data, m), m));
    if (b.kind === "chart") blocks[b.id] = chart(data, b);
    if (b.kind === "table") blocks[b.id] = { rows: data.rows.length, columns: b.columns };
  }
  return { total: doc.data.rows.length, count: data.rows.length, blocks };
}
