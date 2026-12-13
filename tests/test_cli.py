import contextlib
import io
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import charim as c


class CLI(unittest.TestCase):
    def call(self, *args, expect=0):
        with (
            contextlib.redirect_stdout(io.StringIO()) as out,
            contextlib.redirect_stderr(io.StringIO()) as err,
        ):
            status = c.main([str(a) for a in args])
        self.assertEqual(status, expect, err.getvalue()[:300])
        return out.getvalue(), err.getvalue()

    def test_read_and_filter(self):
        out, _ = self.call("check", "report.json")
        self.assertIn("42행", out)
        out, _ = self.call("summary", "report.json", "--where", "지점=연남", "--where", "분야=소설")
        result = json.loads(out)
        self.assertEqual(result["count"], 7)
        self.assertEqual(result["total"], 42)
        self.assertEqual(result["blocks"]["b1"], ["132권", "2,217,600원", "110건"])

    def test_duplicate_filters_invalid_inputs(self):
        for f in [["bad"], ["지점=연남", "지점=서촌"], ["지점=0"], ["이름=김"]]:
            _, err = self.call(
                "summary", "report.json", *(item for v in f for item in ("--where", v)), expect=2
            )
            self.assertTrue(err)

    def test_exclusive_create(self):
        with TemporaryDirectory(prefix="차림-") as d:
            dst = Path(d) / "새 문서.json"
            args = ("refresh", "report.json", "examples/shop.csv", "-o", dst)
            self.call(*args)
            self.assertEqual(dst.read_bytes(), Path("report.json").read_bytes())
            dst.write_bytes(b"keep")
            self.call(*args, expect=2)
            self.assertEqual(dst.read_bytes(), b"keep")
            self.call("check", dst, expect=2)
            self.call("check", dst.parent / "missing", expect=2)
            self.call(
                "refresh", "report.json", "examples/club.csv", "-o", dst.parent / "new.json", expect=2
            )
            self.assertFalse((dst.parent / "new.json").exists())
