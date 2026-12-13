import {
  operations,
  themes,
  limits,
  strip,
  expect,
  width,
  numberPattern,
  needsRows,
  usedColumns,
  encode,
  bytes,
  InputError,
} from "./types";
import type { Data, Sheet } from "./types";
const unsupported = /[\x00-\x08\x0b-\x1f\x7f-\x9f\p{Cs}\u202a-\u202e\u2066-\u2069\ufeff]/u;
const record = (value: unknown, fields: string) => {
  expect(value && typeof value === "object" && !Array.isArray(value), "올바른 파일 형식인지 확인하세요.");
  const names = fields.split(" ");
  expect(
    names.length === Object.keys(value).length && names.every((k) => Object.hasOwn(value, k)),
    "필수 항목이 없거나 지원하지 않는 항목이 있습니다.",
  );
  return value as Record<string, unknown>;
};
function items(value: unknown, min: number, max: number, name: string) {
  expect(
    Array.isArray(value) && value.length >= min && value.length <= max,
    name + " 수는 " + min + "~" + max + " 사이여야 합니다.",
  );
  return value as unknown[];
}
function text(v: unknown, max: number, name: string, optional = false, multi = false) {
  expect(typeof v === "string" && width(v) <= max, name + " 길이는 " + max + "자 이내여야 합니다.");
  expect(
    !unsupported.test(v) && (multi || !/[\n\t]/.test(v)),
    name + "에 지원하지 않는 제어 문자나 줄바꿈이 있습니다.",
  );
  expect(optional || v.trim(), name + "을 입력하세요.");
  return v;
}
function one(v: unknown, options: readonly string[], name: string) {
  expect(typeof v === "string" && options.includes(v), name + "을 목록에서 선택하세요.");
  return v;
}
function integer(v: unknown, start: number, end: number, name: string) {
  expect(
    typeof v === "number" && Number.isInteger(v) && v >= start && v <= end,
    name + " 값은 " + start + "~" + end + " 사이의 정수여야 합니다.",
  );
  return v;
}
export function checkData(value: unknown): Data {
  const obj = record(value, "columns rows");
  const cols = items(obj.columns, 0, limits.columns, "열");
  const seen = new Set<string>();
  for (const c of cols) {
    const name = text(c, 50, "열 이름");
    const key = name.normalize("NFC");
    expect(!seen.has(key) && name.trim() === name, "열 이름 앞뒤 공백이나 중복을 확인하세요.");
    seen.add(key);
  }
  const rows = items(obj.rows, 0, limits.rows, "행");
  expect(rows.length * cols.length <= limits.cells, "최대 60,000개 값까지 넣을 수 있습니다.");
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    expect(Array.isArray(r) && r.length === cols.length, i + 2 + "번째 레코드의 열 수가 다릅니다.");
    for (const cell of r) text(cell, limits.cell, "셀", true, true);
  }
  return value as Data;
}
type Info = { numeric: boolean; short: boolean; distinct: number; missing: number };
const cache = new WeakMap<Data, ReadonlyMap<string, Info>>();
export function profiles(data: Data): ReadonlyMap<string, Info> {
  const prior = cache.get(data);
  if (prior) return prior;
  const out = new Map<string, Info>();
  data.columns.forEach((name, i) => {
    const values = data.rows.map((r) => r[i]);
    const filled = values.map(strip).filter(Boolean);
    out.set(name, {
      numeric: filled.every((s) => numberPattern.test(s)),
      short: values.every((s) => s.length <= 120 && width(s) <= 60 && !/[\n\t]/.test(s)),
      distinct: new Set(values).size,
      missing: values.length - filled.length,
    });
  });
  cache.set(data, out);
  return out;
}
export function columnsOf(data: Data) {
  const info = profiles(data);
  const numbers = data.columns.filter((k) => info.get(k)!.numeric);
  const groups = data.columns.filter((k) => info.get(k)!.short);
  const filters = groups.filter((k) => info.get(k)!.distinct <= limits.options);
  return { numbers, groups, filters, info };
}
function measure(value: unknown, data: Data) {
  const m = record(value, "label op field places unit");
  const op = one(m.op, Object.keys(operations), "집계 방식");
  text(m.label, 40, "지표 이름");
  text(m.unit, 10, "단위", true);
  integer(m.places, 0, 4, "소수 자릿수");
  if (op === "count") expect(m.field === "", "행 수에는 열을 지정하지 않습니다.");
  else {
    const key = one(m.field, data.columns, "집계 열");
    if (op !== "unique")
      expect(profiles(data).get(key)?.numeric, "합계·평균·최솟값·최댓값에는 숫자 열을 골라 주세요.");
  }
  if (op === "count" || op === "unique") expect(m.places === 0, "개수는 정수로 표시합니다.");
}
export function validate(value: unknown, shared = false): Sheet {
  const doc = record(value, "format page data filters blocks");
  expect(doc.format === "charim/1", "차림 1.0 JSON 파일을 선택하세요.");
  const p = record(doc.page, "title kicker description footer theme mode wide");
  text(p.title, 96, "제목");
  text(p.kicker, 80, "머리글", true);
  text(p.description, 500, "설명", true, true);
  text(p.footer, 320, "꼬리글", true, true);
  one(p.theme, Object.keys(themes), "강조 색상");
  one(p.mode, ["light", "dark"], "화면 모드");
  expect(typeof p.wide === "boolean", "화면 너비를 확인하세요.");
  const data = checkData(doc.data);
  const { groups, filters } = columnsOf(data);
  const chosen = items(doc.filters, 0, 2, "필터");
  for (const key of chosen) one(key, filters, "필터 열");
  expect(new Set(chosen).size === chosen.length, "다른 필터를 선택하세요.");
  const ids = new Set<string>();
  for (const b of items(doc.blocks, 0, limits.blocks, "블록")) {
    expect(b !== null && typeof b === "object" && "kind" in b && "id" in b, "블록 정보를 확인하세요.");
    expect(
      typeof b.id === "string" && /^b[1-9][0-9]{0,7}$/.test(b.id) && !ids.has(b.id),
      "블록 ID가 올바르지 않거나 중복됩니다.",
    );
    ids.add(b.id);
    if (b.kind === "divider") record(b, "id kind");
    else if (b.kind === "metrics") {
      const m = record(b, "id kind items");
      for (const entry of items(m.items, 1, 4, "지표")) measure(entry, data);
    } else if (b.kind === "chart") {
      const c = record(b, "id kind title measure category style order limit");
      text(c.title, 96, "차트 제목");
      measure(c.measure, data);
      one(c.category, groups, "차트 그룹");
      one(c.style, ["line", "bar"], "차트 모양");
      one(c.order, ["source", "asc", "desc"], "정렬");
      integer(c.limit, 2, 24, "차트 항목 수");
    } else if (b.kind === "table") {
      const t = record(b, "id kind title columns size download");
      text(t.title, 96, "표 제목");
      const cols = items(t.columns, 1, 12, "표의 열");
      for (const col of cols) one(col, data.columns, "표의 열");
      expect(new Set(cols).size === cols.length, "다른 열을 선택하세요.");
      expect(
        typeof t.size === "number" && [5, 10, 20, 50].includes(t.size),
        "표의 페이지 크기를 선택하세요.",
      );
      expect(typeof t.download === "boolean", "CSV 다운로드 설정을 확인하세요.");
    } else {
      one(b.kind, ["header", "body", "notice"], "블록 종류");
      text(
        record(b, "id kind text").text,
        b.kind === "header" ? 120 : 2000,
        "본문",
        false,
        b.kind !== "header",
      );
    }
  }
  const result = doc as Sheet;
  if (needsRows(result)) expect(data.rows.length, "필터·지표·차트·표를 만들려면 데이터 행이 필요합니다.");
  if (shared)
    expect(
      usedColumns(result).length === data.columns.length && (needsRows(result) || !data.rows.length),
      "사용하지 않은 열 또는 행이 있습니다.",
    );
  expect(bytes(encode(result)) <= limits.json, "문서가 4 MiB를 초과했습니다.");
  return result;
}
// Only scan after JSON.parse establishes balanced strings and braces. Repeated
// properties would otherwise be collapsed before the document could be checked.
function checkNames(raw: string) {
  const objects: Set<string>[] = [];
  for (let pos = 0; pos < raw.length; pos++) {
    const ch = raw[pos];
    if (ch === "{") {
      expect(objects.length < 10, "JSON 중첩이 너무 깊습니다.");
      objects.push(new Set());
    }
    if (ch === "}") objects.pop();
    if (ch !== '"') continue;
    const begin = pos++;
    while (raw[pos] !== '"') pos += raw[pos] === "\\" ? 2 : 1;
    const end = pos;
    while (/\s/.test(raw[pos + 1] ?? "")) pos++;
    if (raw[pos + 1] !== ":") continue;
    expect(end - begin <= 120, "JSON 항목 이름이 너무 깁니다.");
    const key: string = JSON.parse(raw.slice(begin, end + 1));
    const keys = objects[objects.length - 1];
    expect(!keys.has(key) && keys.size < 30, "중복되거나 너무 많은 JSON 항목이 있습니다.");
    keys.add(key);
  }
}
export function parse(input: string, shared = false) {
  expect(bytes(input) <= limits.json, "JSON은 4 MiB까지 열 수 있습니다.");
  const raw = input.replace(/^\ufeff/, "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new InputError("올바른 JSON 파일인지 확인하세요.");
  }
  checkNames(raw);
  return validate(parsed, shared);
}
