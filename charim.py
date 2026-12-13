"""차림 1.0 · 보고서 데이터와 집계. Python 표준 라이브러리만 사용합니다.

python charim.py check report.json
python charim.py summary report.json --where 지점=연남
python charim.py refresh report.json updated.csv -o next.json
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import re
import stat
import sys
import unicodedata
from collections.abc import Iterable
from functools import cmp_to_key
from pathlib import Path
from typing import Any

VERSION = "charim/1"
LIMIT = 4 * 1024 * 1024
CSV_LIMIT = 2 * 1024 * 1024
SCALE = 10_000
MAX_ROWS = 5000
MAX_COLUMNS = 24
MAX_CELLS = 60000
MAX_OPTIONS = 120
MAX_BLOCKS = 24
MAX_CELL = 1024
NUMERIC = re.compile(r"[+-]?(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,4})?")
CONTROLS = re.compile(r"[\x00-\x08\x0b-\x1f\x7f-\x9f\ud800-\udfff\u202a-\u202e\u2066-\u2069\ufeff]")
MEASURE_KEYS = "label op field places unit"
THEMES = {
    "iris": ("#5540ce", "#b7abff"),
    "sea": ("#006e68", "#61d8bf"),
    "berry": ("#b13462", "#ff99bb"),
    "blue": ("#1668b4", "#85caff"),
    "amber": ("#a45507", "#ffbf75"),
    "ink": ("#303846", "#c5d4ea"),
}
OPS = {
    "count": "행 수",
    "sum": "합계",
    "mean": "평균",
    "min": "최솟값",
    "max": "최댓값",
    "unique": "고유값 수",
}
Object = dict[str, Any]
Rows = list[list[str]]
Fraction = tuple[int, int]


class Invalid(ValueError):
    """Displayable input error without a copy of a private row."""


def expect(ok: Any, message: str) -> None:
    if not ok:
        raise Invalid(message)


def record(value: Any, fields: str) -> Object:
    expect(
        isinstance(value, dict) and set(value) == set(fields.split()),
        "파일에 필수 항목이 빠졌거나 지원하지 않는 속성이 있습니다.",
    )
    return value


def items(value: Any, least: int, most: int, name: str) -> list:
    expect(
        isinstance(value, list) and least <= len(value) <= most,
        f"{name} 수는 {least}~{most} 사이여야 합니다.",
    )
    return value


def text(value: Any, limit: int, name: str, *, optional=False, multiline=False) -> str:
    expect(isinstance(value, str) and len(value) <= limit, f"{name} 길이는 {limit}자 이내여야 합니다.")
    expect(
        not CONTROLS.search(value) and (multiline or not re.search("[\t\n]", value)),
        f"{name}에 지원하지 않는 제어 문자나 줄바꿈이 있습니다.",
    )
    expect(optional or value.strip(), f"{name}을 입력하세요.")
    return value


def one_of(value: Any, choices: Iterable[str], name: str) -> str:
    expect(isinstance(value, str) and value in choices, f"{name}을 목록에서 선택하세요.")
    return value


def integer(value: Any, least: int, most: int, name: str) -> int:
    expect(
        type(value) is int and least <= value <= most,
        f"{name} 항목에는 {least}부터 {most}까지의 정수를 사용하세요.",
    )
    return value


def names(values: list[str]) -> None:
    seen = set()
    for name in values:
        text(name, 50, "열 이름")
        key = unicodedata.normalize("NFC", name)
        expect(name == name.strip() and key not in seen, "열 이름 앞뒤 공백이나 중복을 확인하세요.")
        seen.add(key)


def decimal_units(value: str) -> int | None:
    """Decimal as 1/10000 units. A blank never contributes to an average."""
    value = value.strip(" \t")
    if not value:
        return None
    expect(
        NUMERIC.fullmatch(value),
        "숫자 열의 형식을 확인하세요. 쉼표와 단위를 빼고 정수 10자리와 소수 4자리까지 입력하세요.",
    )
    sign = -1 if value.startswith("-") else 1
    left, _, right = value.lstrip("+-").partition(".")
    return sign * (int(left) * SCALE + int(right.ljust(4, "0")))


def dataset(data: Object) -> Object:
    record(data, "columns rows")
    columns = items(data["columns"], 0, MAX_COLUMNS, "열")
    names(columns)
    rows = items(data["rows"], 0, MAX_ROWS, "행")
    expect(len(rows) * len(columns) <= MAX_CELLS, "한 문서에 값은 총 60,000개까지 담을 수 있습니다.")
    for i, row in enumerate(rows, 2):
        expect(isinstance(row, list) and len(row) == len(columns), f"{i}번째 레코드의 열 수가 다릅니다.")
        for cell in row:
            text(cell, MAX_CELL, "셀", optional=True, multiline=True)
    return data


def profiles(data: Object) -> dict[str, Object]:
    info = {}
    for i, name in enumerate(data["columns"]):
        values = [r[i] for r in data["rows"]]
        filled = [s for s in values if s.strip(" \t")]
        info[name] = {
            "numeric": all(NUMERIC.fullmatch(s.strip(" \t")) for s in filled),
            "short": all(len(v) <= 60 and "\n" not in v and "\t" not in v for v in values),
            "distinct": len(set(values)),
            "missing": len(values) - len(filled),
        }
    return info


def validate_measure(raw: Object, info: dict[str, Object]) -> None:
    m = record(raw, MEASURE_KEYS)
    op = one_of(m["op"], OPS, "집계 방식")
    text(m["label"], 40, "지표 이름")
    text(m["unit"], 10, "단위", optional=True)
    integer(m["places"], 0, 4, "소수 자릿수")
    if op == "count":
        expect(m["field"] == "", "행 수에는 열을 지정하지 않습니다.")
    else:
        key = one_of(m["field"], info, "집계할 열")
        if op != "unique":
            expect(info[key]["numeric"], "합계·평균·최솟값·최댓값에는 숫자 열을 골라 주세요.")
    if op in {"count", "unique"}:
        expect(m["places"] == 0, "개수는 정수로 표시합니다.")


def used_columns(doc: Object) -> list[str]:
    used = set(doc["filters"])
    for b in doc["blocks"]:
        if b["kind"] == "metrics":
            used.update(m["field"] for m in b["items"])
        if b["kind"] == "chart":
            used.update((b["category"], b["measure"]["field"]))
        if b["kind"] == "table":
            used.update(b["columns"])
    return [v for v in doc["data"]["columns"] if v in used]


def uses_rows(doc: Object) -> bool:
    return bool(doc["filters"]) or any(b["kind"] in {"metrics", "chart", "table"} for b in doc["blocks"])


def validate(raw: Any, *, public=False) -> Object:
    doc = record(raw, "format page data filters blocks")
    expect(doc["format"] == VERSION, "차림 1.0 JSON 파일을 선택하세요.")
    page = record(doc["page"], "title kicker description footer theme mode wide")
    text(page["title"], 96, "제목")
    text(page["kicker"], 80, "머리글", optional=True)
    text(page["description"], 500, "설명", optional=True, multiline=True)
    text(page["footer"], 320, "꼬리글", optional=True, multiline=True)
    one_of(page["theme"], THEMES, "강조 색상")
    one_of(page["mode"], ["light", "dark"], "색상 모드")
    expect(type(page["wide"]) is bool, "화면 너비를 확인하세요.")
    data = dataset(doc["data"])
    info = profiles(data)
    filters = items(doc["filters"], 0, 2, "필터")
    for name in filters:
        key = one_of(name, info, "필터 열")
        expect(
            info[key]["short"] and info[key]["distinct"] <= MAX_OPTIONS,
            "필터에는 60자 이내의 한 줄 값이 120종 이하인 열을 고르세요.",
        )
    expect(len(set(filters)) == len(filters), "다른 필터 열을 선택하세요.")
    seen = set()
    for b in items(doc["blocks"], 0, MAX_BLOCKS, "블록"):
        expect(isinstance(b, dict) and "id" in b and "kind" in b, "블록 정보를 확인하세요.")
        key, kind = b["id"], b["kind"]
        expect(
            isinstance(key, str) and re.fullmatch(r"b[1-9][0-9]{0,7}", key) and key not in seen,
            "블록 ID가 올바르지 않거나 중복됩니다.",
        )
        seen.add(key)
        one_of(kind, ["header", "body", "notice", "divider", "metrics", "chart", "table"], "블록 종류")
        if kind == "divider":
            record(b, "id kind")
        elif kind in {"header", "body", "notice"}:
            record(b, "id kind text")
            text(b["text"], 120 if kind == "header" else 2000, "본문", multiline=kind != "header")
        elif kind == "metrics":
            record(b, "id kind items")
            for value in items(b["items"], 1, 4, "지표"):
                validate_measure(value, info)
        elif kind == "chart":
            record(b, "id kind title measure category style order limit")
            text(b["title"], 96, "차트 제목")
            validate_measure(b["measure"], info)
            field = one_of(b["category"], info, "묶을 열")
            expect(info[field]["short"], "차트는 범주가 60자 이내인 한 줄 열로 묶어 주세요.")
            one_of(b["style"], ["bar", "line"], "차트 모양")
            one_of(b["order"], ["source", "asc", "desc"], "표시 순서")
            integer(b["limit"], 2, 24, "차트 항목 수")
        elif kind == "table":
            record(b, "id kind title columns size download")
            text(b["title"], 96, "표 제목")
            cols = items(b["columns"], 1, 12, "표의 열")
            for col in cols:
                one_of(col, info, "표의 열")
            expect(len(set(cols)) == len(cols), "표에 같은 열을 두 번 넣을 수 없습니다.")
            expect(
                type(b["size"]) is int and b["size"] in [5, 10, 20, 50], "표의 페이지 크기를 확인하세요."
            )
            expect(type(b["download"]) is bool, "CSV 다운로드 설정을 확인하세요.")
    if uses_rows(doc):
        expect(data["rows"], "지표·차트·표와 필터에는 데이터 행이 필요합니다.")
    if public:
        expect(
            used_columns(doc) == data["columns"] and (uses_rows(doc) or not data["rows"]),
            "사용하지 않은 열 또는 행이 있습니다. 편집기에서 공유본을 새로 내보내세요.",
        )
    expect(len(encode(doc)) <= LIMIT, "문서가 4 MiB를 초과했습니다.")
    return doc


def encode(doc: Object) -> bytes:
    return (json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")


def parse(source: bytes, *, public=False) -> Object:
    expect(len(source) <= LIMIT, "문서가 4 MiB를 초과했습니다.")

    def unique(pairs):
        obj = {}
        for key, value in pairs:
            expect(key not in obj, "JSON에 같은 키가 두 번 들어 있습니다.")
            obj[key] = value
        return obj

    try:
        raw = json.loads(source.decode("utf-8-sig"), object_pairs_hook=unique)
    except Invalid:
        raise
    except (UnicodeError, ValueError, RecursionError) as error:
        raise Invalid("UTF-8 JSON 파일의 형식을 확인하세요.") from error
    return validate(raw, public=public)


def read(path: Path, limit: int = LIMIT) -> bytes:
    st = path.lstat()
    expect(stat.S_ISREG(st.st_mode) and not path.is_symlink(), "일반 파일만 열 수 있습니다.")
    expect(st.st_size <= limit, "파일 용량이 한도를 초과합니다.")
    with path.open("rb") as f:
        body = f.read(limit + 1)
    expect(len(body) <= limit, "파일 용량이 한도를 초과합니다.")
    return body


def load(path: Path, *, public=False) -> Object:
    return parse(read(path), public=public)


def filter_values(doc: Object, key: str) -> list[str]:
    i = doc["data"]["columns"].index(key)
    return list(dict.fromkeys(row[i] for row in doc["data"]["rows"]))


def selected(doc: Object, chosen: dict[str, str]) -> Rows:
    indices = []
    for name, value in chosen.items():
        expect(name in doc["filters"], "문서에 설정한 필터만 사용할 수 있습니다.")
        expect(value in filter_values(doc, name), "필터 목록에 없는 값입니다.")
        indices.append((doc["data"]["columns"].index(name), value))
    return [row for row in doc["data"]["rows"] if all(row[i] == v for i, v in indices)]


def aggregate(columns: list[str], rows: Rows, m: Object) -> Fraction | None:
    op = m["op"]
    if op == "count":
        return len(rows) * SCALE, 1
    i = columns.index(m["field"])
    if op == "unique":
        return len({r[i] for r in rows if r[i].strip(" \t")}) * SCALE, 1
    values = [v for row in rows if (v := decimal_units(row[i])) is not None]
    if not values:
        return None
    if op == "min":
        return min(values), 1
    if op == "max":
        return max(values), 1
    return sum(values), len(values) if op == "mean" else 1


def rounded(raw: Fraction, places: int) -> int:
    value, den = raw
    den *= 10 ** (4 - places)
    return (-1 if value < 0 else 1) * ((abs(value) * 2 + den) // (2 * den))


def display(raw: Fraction | None, m: Object) -> str:
    if raw is None:
        return "—"
    p = m["places"]
    n = rounded(raw, p)
    whole, frac = divmod(abs(n), 10**p)
    return ("-" if n < 0 else "") + f"{whole:,}" + (f".{frac:0{p}d}" if p else "") + m["unit"]


def label(value: str) -> str:
    if value == "":
        return "빈 값"
    if value == "빈 값" or value == "전체" or value.startswith("값 · "):
        return "값 · " + value
    return value


def chart(columns: list[str], rows: Rows, b: Object) -> Object:
    i = columns.index(b["category"])
    groups: dict[str, Rows] = {}
    for r in rows:
        groups.setdefault(r[i], []).append(r)
    m = b["measure"]
    entries = [
        (key, v) for key, group in groups.items() if (v := aggregate(columns, group, m)) is not None
    ]

    def compare(a, b):
        return a[1][0] * b[1][1] - b[1][0] * a[1][1]

    if b["order"] != "source":
        entries.sort(key=cmp_to_key(compare), reverse=b["order"] == "desc")
    return {
        "total": len(groups),
        "missing": len(groups) - len(entries),
        "points": [
            {"key": label(k), "display": display(v, m), "scaled": str(rounded(v, m["places"]))}
            for k, v in entries[: b["limit"]]
        ],
    }


def summary(doc: Object, chosen: dict[str, str]) -> Object:
    rows = selected(doc, chosen)
    columns = doc["data"]["columns"]
    blocks = {}
    for b in doc["blocks"]:
        if b["kind"] == "metrics":
            blocks[b["id"]] = [display(aggregate(columns, rows, m), m) for m in b["items"]]
        elif b["kind"] == "chart":
            blocks[b["id"]] = chart(columns, rows, b)
        elif b["kind"] == "table":
            blocks[b["id"]] = {"rows": len(rows), "columns": b["columns"]}
    return {"total": len(doc["data"]["rows"]), "count": len(rows), "blocks": blocks}


def subset(columns: list[str], rows: Rows, keep: list[str]) -> Rows:
    pos = [columns.index(key) for key in keep]
    return [[r[i] for i in pos] for r in rows]


def safe_cell(value: str) -> str:
    # Keep spreadsheet software from treating a text value as a formula.
    if value.startswith(("\t", "\r", "\n")) or (
        value.lstrip().startswith(("=", "+", "-", "@", "＋", "－", "＝", "＠"))
        and not NUMERIC.fullmatch(value)
    ):
        return "'" + value
    return value


def csv_table(columns: list[str], rows: Rows) -> bytes:
    dst = io.StringIO(newline="")
    writer = csv.writer(dst, quoting=csv.QUOTE_ALL, lineterminator="\r\n")
    for row in [columns, *rows]:
        writer.writerow([safe_cell(cell) for cell in row])
    return dst.getvalue().encode("utf-8-sig")


def refresh(doc: Object, raw: bytes, delimiter: str = ",") -> Object:
    expect(len(raw) <= CSV_LIMIT, "CSV는 2 MiB까지 가능합니다.")
    try:
        content = raw.decode("utf-8-sig").replace("\r\n", "\n").replace("\r", "\n")
        parsed = csv.reader(io.StringIO(content, newline=""), delimiter=delimiter, strict=True)
        columns = next(parsed, [])
        items(columns, 1, MAX_COLUMNS, "열")
        names(columns)
        rows = []
        for i, row in enumerate(parsed, 2):
            expect(
                i <= MAX_ROWS + 1 and (i - 1) * len(columns) <= MAX_CELLS,
                "CSV가 행 또는 셀 수를 초과했습니다.",
            )
            expect(len(row) == len(columns), f"{i}번째 레코드의 열 수를 확인하세요.")
            rows.append(row)
    except (UnicodeError, csv.Error) as exc:
        raise Invalid("UTF-8 CSV의 따옴표와 구분자를 확인하세요.") from exc
    dataset({"columns": columns, "rows": rows})
    used = used_columns(doc)
    expect(all(name in columns for name in used), "기존 문서의 필수 열을 찾지 못했습니다.")
    keep = subset(columns, rows, used) if uses_rows(doc) else []
    return validate({**doc, "data": {"columns": used, "rows": keep}}, public=True)


def main(argv=None) -> int:
    p = argparse.ArgumentParser(
        description="차림 · 공유용 보고서 확인과 새 CSV 교체", allow_abbrev=False
    )
    sub = p.add_subparsers(dest="cmd", required=True)
    for name in ["check", "summary", "refresh"]:
        cmd = sub.add_parser(name)
        cmd.add_argument("file", type=Path)
        if name == "summary":
            cmd.add_argument("--where", metavar="열=값", action="append", default=[])
        if name == "refresh":
            cmd.add_argument("csv", type=Path)
            cmd.add_argument("--delimiter", choices=["comma", "tab", "semicolon"], default="comma")
            cmd.add_argument("-o", "--out", type=Path, required=True)
    args = p.parse_args(argv)
    try:
        doc = load(args.file, public=True)
        if args.cmd == "refresh":
            result = refresh(
                doc,
                read(args.csv, CSV_LIMIT),
                {"comma": ",", "tab": "\t", "semicolon": ";"}[args.delimiter],
            )
            with args.out.open("xb") as out:
                out.write(encode(result))
            print("새 보고서 파일을 저장했습니다.")
        elif args.cmd == "summary":
            chosen = {}
            for item in args.where:
                matches = [k for k in doc["filters"] if item.startswith(k + "=")]
                expect(
                    len(matches) == 1 and matches[0] not in chosen,
                    "필터 열과 값을 열=값 형식으로 지정하세요.",
                )
                chosen[matches[0]] = item[len(matches[0]) + 1 :]
            print(json.dumps(summary(doc, chosen), ensure_ascii=False, indent=2))
        else:
            print(
                f"차림 1.0 · {len(doc['blocks'])}블록 · {len(doc['data']['columns'])}열 · {len(doc['data']['rows'])}행"
            )
        return 0
    except FileExistsError:
        message = "덮어쓰지 않습니다. 새 파일 이름을 지정하세요."
    except Invalid as exc:
        message = str(exc)
    except OSError:
        message = "경로와 파일 권한을 확인하세요."
    print(message, file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
