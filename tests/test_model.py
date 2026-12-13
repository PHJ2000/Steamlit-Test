"""Reference tests for data validation, a fresh dataset and exact calculations."""

import copy
import random
import unittest
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from tempfile import TemporaryDirectory

import charim as c
from tools import examples


class Model(unittest.TestCase):
    def setUp(self):
        self.shop = examples.shop()

    def test_included_starters_and_fixtures(self):
        for name, body in examples.files():
            self.assertEqual(Path(name).read_bytes(), body)
            if name.endswith(".json") and "themes" not in name:
                self.assertEqual(c.encode(c.parse(body, public=True)), body)
        self.assertEqual(c.summary(self.shop, {})["blocks"]["b1"], ["591권", "9,825,300원", "496건"])
        self.assertEqual(
            c.summary(self.shop, {"지점": "연남"})["blocks"]["b1"], ["324권", "5,359,300원", "271건"]
        )

    def test_decimal_oracle(self):
        rng = random.Random(31415926)
        columns = ["값"]
        for i in range(900):
            n = rng.randrange(1, 90)
            rows = [[str(Decimal(rng.randrange(-99999999999999, 10**14)) / 10000)] for _ in range(n)]
            values = [Decimal(r[0]) for r in rows]
            rows.extend([[""], ["  "]])
            for kind, v in [
                ("sum", sum(values)),
                ("mean", sum(values) / n),
                ("min", min(values)),
                ("max", max(values)),
            ]:
                p = rng.randrange(5)
                m = examples.metric("값", kind, "값", "원", p)
                expected = v.quantize(Decimal(10) ** -p, rounding=ROUND_HALF_UP)
                self.assertEqual(
                    c.display(c.aggregate(columns, rows, m), m), f"{expected:,.{p}f}원", str(i)
                )

    def test_halfway_negative_and_blank_values(self):
        for value, formatted in [
            ("-.05", None),
            ("-0.005", "-0.01"),
            ("0.005", "0.01"),
            ("-0.0001", "0.00"),
            ("", "—"),
            ("  ", "—"),
            ("0", "0.00"),
        ]:
            m = examples.metric("수", "mean", "수", "", 2)
            if formatted is None:
                with self.assertRaises(c.Invalid):
                    c.decimal_units(value)
            else:
                self.assertEqual(c.display(c.aggregate(["수"], [[value]], m), m), formatted)
        self.assertEqual(
            c.aggregate(["수"], [["1"], ["1"], [" 1 "], [""]], {"op": "unique", "field": "수"}),
            (20000, 1),
        )

    def test_filtered_empty_has_no_values(self):
        doc = copy.deepcopy(self.shop)
        doc["data"]["rows"] = [
            row for row in doc["data"]["rows"] if not (row[1] == "서촌" and row[2] == "소설")
        ]
        result = c.summary(c.validate(doc), {"지점": "서촌", "분야": "소설"})
        self.assertEqual(result["count"], 0)
        self.assertEqual(result["blocks"]["b1"], ["—"] * 3)
        self.assertEqual(result["blocks"]["b2"]["points"], [])
        for bad in [{"요일": "월요일"}, {"분야": "none"}]:
            with self.assertRaises(c.Invalid):
                c.summary(doc, bad)

    def test_controls_invalid_numbers_and_oversized_payloads(self):
        for v in ["12.34567", "1e6", "-01", "99999999999", "NaN", "무효", "2,900"]:
            with self.assertRaises(c.Invalid):
                c.decimal_units(v)
        for v in ["a\rb", "A\0", "a\u202e", "\udf01", "x" * 1025]:
            with self.assertRaises(c.Invalid):
                c.dataset({"columns": ["열"], "rows": [[v]]})
        with self.assertRaises(c.Invalid):
            c.parse(b" " * (c.LIMIT + 1))
        with self.assertRaises(c.Invalid):
            c.dataset({"columns": ["열"], "rows": [["x"]] * 5001})
        with self.assertRaises(c.Invalid):
            c.dataset({"columns": ["열"] * 25, "rows": []})

    def test_duplicate_and_invalid_keys(self):
        for raw in [
            b"[]",
            b"null",
            b"\xff",
            b"{}",
            b"[" * 6000 + b"]" * 6000,
            c.encode(self.shop).replace(b'"title"', rb'"t\u0069tle":"first","title"'),
            c.encode(self.shop).replace(b'"sum"', b'"custom"'),
            c.encode(self.shop).replace(b'"wide":true', b'"wide":1'),
            c.encode(self.shop).replace(b'"b1"', b'"b2"'),
            c.encode(self.shop).replace(b'"limit":7', b'"limit":77'),
            c.encode(self.shop).replace(b'"unit"', b'"__proto__"'),
            c.encode(self.shop).replace(b'"theme"', b'"unexpected"'),
        ]:
            with self.subTest(prefix=raw[:15]), self.assertRaises(c.Invalid):
                c.parse(raw)

    def test_public_files_cannot_hide_values(self):
        data = self.shop["data"]
        data["columns"].append("비공개")
        for row in data["rows"]:
            row.append("내부용")
        c.validate(self.shop)
        with self.assertRaises(c.Invalid):
            c.validate(self.shop, public=True)
        doc = examples.hello()
        doc["data"] = {"columns": [], "rows": [[], []]}
        with self.assertRaises(c.Invalid):
            c.validate(doc, public=True)

    def test_count_only_does_not_expose_input(self):
        d = examples.hello()
        d["blocks"].append(
            {"id": "b9", "kind": "metrics", "items": [examples.metric("인원", "count", "")]}
        )
        d["data"]["rows"] = [[]]
        loaded = c.refresh(d, "사번\n0001\n0002\n".encode())
        self.assertNotIn("0001", c.encode(loaded).decode())
        self.assertEqual(c.summary(loaded, {})["blocks"]["b9"], ["2"])

    def test_csv_refresh_new_order_and_undisplayed_field(self):
        text = '참고;분야;지점;판매량;매출;주문;요일\r\n"메모\r\n두줄";소설;연남;2;40000;2;월요일\r\n'
        doc = c.refresh(self.shop, text.encode("utf-8-sig"), ";")
        self.assertEqual(doc["data"]["rows"], [["월요일", "연남", "소설", "2", "40000", "2"]])
        self.assertNotIn("참고", c.encode(doc).decode())
        self.assertNotEqual(self.shop["data"]["rows"], doc["data"]["rows"])
        self.assertEqual(c.summary(doc, {})["blocks"]["b1"], ["2권", "40,000원", "2건"])

    def test_csv_refresh_rejects_missing_and_invalid(self):
        for payload in [
            b"\xff",
            b"missing\nx\n",
            b"a,a\nx,y\n",
            b'a,b\n"1,2',
            b"a,b\n1,2,3\n",
            b"X\n" + b"c\n" * 5001,
            b"a\n" + b"x" * c.CSV_LIMIT,
            Path("examples/shop.csv").read_bytes().replace(b",11,", b",not-number,", 1),
        ]:
            with self.subTest(prefix=payload[:10]), self.assertRaises(c.Invalid):
                c.refresh(self.shop, payload)

    def test_sheet_csv(self):
        out = c.csv_table(["=식", "단위"], [["@name", "-23.52"], ['a"\n값', "\t+2"]])
        self.assertEqual(
            out.decode(), '\ufeff"\'=식","단위"\r\n"\'@name","-23.52"\r\n"a""\n값","\'\t+2"\r\n'
        )

    def test_file_safety(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp)
            with self.assertRaises(c.Invalid):
                c.read(path)
            target = path / "file.json"
            target.write_bytes(b"text")
            with self.assertRaises(c.Invalid):
                c.read(target, 3)
            try:
                (path / "link").symlink_to(target)
            except OSError:
                self.skipTest("symlink not supported")
            with self.assertRaises(c.Invalid):
                c.read(path / "link")
