import { InputError, bytes, expect, limits, numberPattern } from "./types";
import type { Data } from "./types";
import { checkData } from "./validation";

export const delimiters = { auto: "자동 감지", comma: "쉼표 (,)", tab: "탭", semicolon: "세미콜론 (;)" };
export type Delimiter = keyof typeof delimiters;
const symbols = { comma: ",", tab: "\t", semicolon: ";" };
export type Choice = keyof typeof symbols;
function read(text: string, sep: string) {
  const rows: string[][] = [];
  let cell = "",
    row: string[] = [],
    quoted = false,
    end = false;
  function put() {
    expect(row.length < limits.columns, "최대 24개 열까지 열 수 있습니다.");
    row.push(cell);
    cell = "";
    end = false;
  }
  function finish() {
    put();
    expect(rows.length <= limits.rows, "5,000행을 넘습니다. 원문을 줄여 주세요.");
    expect(
      rows.length === 0 || rows[0].length === row.length,
      rows.length + 1 + "번째 레코드의 열 수가 다릅니다. 구분자를 확인하세요.",
    );
    expect(rows.length * row.length <= limits.cells, "최대 60,000개 값까지 열 수 있습니다.");
    rows.push(row);
    row = [];
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          end = true;
        }
      } else cell += c;
    } else if (c === sep) put();
    else if (c === "\n") finish();
    else if (end)
      throw new InputError(rows.length + 1 + "번째 레코드의 닫는 따옴표 바로 뒤에 구분자가 필요합니다.");
    else if (c === '"' && !cell) quoted = true;
    else cell += c;
    expect(cell.length <= 2 * limits.cell, "한 셀은 1,024자 이내로 줄여 주세요.");
  }
  expect(!quoted, "마지막 따옴표를 닫아 주세요.");
  if (cell || row.length || end) finish();
  expect(rows.length > 1, "헤더와 데이터 행을 한 줄씩 입력하세요.");
  const [columns, ...body] = rows;
  return checkData({ columns, rows: body });
}
export function csv(input: string, choice: Delimiter = "auto") {
  expect(bytes(input) <= limits.csv, "CSV는 2 MiB까지 지원합니다.");
  const text = input.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  if (choice !== "auto") return { data: read(text, symbols[choice]), delimiter: choice };
  const valid: { data: Data; delimiter: Choice }[] = [];
  const errors: unknown[] = [];
  for (const key of Object.keys(symbols) as Choice[]) {
    try {
      valid.push({ data: read(text, symbols[key]), delimiter: key });
    } catch (e) {
      errors.push(e);
    }
  }
  const multi = valid.filter((x) => x.data.columns.length > 1);
  expect(multi.length <= 1, "구분자가 여러 개일 수 있습니다. 하나를 지정하세요.");
  if (multi.length) return multi[0];
  // Do not silently flatten a broken multi-column header to a single column.
  if (valid.length && !/[,;\t]/.test(text.split("\n", 1)[0])) return valid[0];
  if (errors.length) throw errors[0];
  throw new InputError("구분자를 지정해 주세요.");
}
export function safeCell(cell: string) {
  const unsafe = /^[\t\r\n]/.test(cell) || (/^\s*[=+\-@＋－＝＠]/u.test(cell) && !numberPattern.test(cell));
  return (unsafe ? "'" : "") + cell;
}
export function tableCsv(data: Data) {
  return (
    "\ufeff" +
    [data.columns, ...data.rows]
      .map((row) => row.map((v) => '"' + safeCell(v).replaceAll('"', '""') + '"').join(",") + "\r\n")
      .join("")
  );
}
