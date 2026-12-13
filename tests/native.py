"""Run these integration tests with Streamlit installed."""

import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from streamlit.testing.v1 import AppTest

import charim
from tools import examples

os.environ["STREAMLIT_BROWSER_GATHER_USAGE_STATS"] = "false"


class Native(unittest.TestCase):
    def app(self, doc):
        case = TemporaryDirectory(prefix="charim-streamlit-")
        self.addCleanup(case.cleanup)
        root = Path(case.name)
        (root / "report.json").write_bytes(charim.encode(doc))
        (root / "app.py").write_bytes(Path("app.py").read_bytes())
        app = AppTest.from_file(str(root / "app.py"), default_timeout=12).run()
        self.assertFalse(app.exception)
        return app

    def test_all_starters(self):
        for fn in (examples.shop, examples.club, examples.letter, examples.hello):
            doc = fn()
            app = self.app(doc)
            self.assertFalse(app.error)
            self.assertEqual(app.title[0].value, doc["page"]["title"])
            self.assertEqual(
                len(app.subheader), sum(b["kind"] in ["table", "chart"] for b in doc["blocks"])
            )
            self.assertEqual(len(app.header), sum(b["kind"] == "header" for b in doc["blocks"]))

    def test_pagination_then_filters(self):
        doc = examples.shop()
        app = self.app(doc)
        app.selectbox[2].select(5).run()
        self.assertFalse(app.exception)
        self.assertTrue(any("41" in c.value and "42" in c.value for c in app.caption))
        for i, shop in enumerate(["연남", "서촌"], 1):
            for k, genre in enumerate(["소설", "에세이", "인문"], 1):
                app.selectbox[0].select(i)
                app.selectbox[1].select(k).run()
                expected = charim.summary(doc, {"지점": shop, "분야": genre})
                self.assertFalse(app.exception)
                self.assertEqual([v.value for v in app.metric], expected["blocks"]["b1"])
                self.assertEqual(len(app.selectbox), 2)
        app.selectbox[0].select(0)
        app.selectbox[1].select(0).run()
        self.assertEqual(app.metric[0].value, "591권")
        self.assertEqual(len(app.selectbox), 3)

    def test_titles_and_markdown(self):
        doc = examples.hello()
        doc["page"]["title"] = "A [B] / #1"
        doc["blocks"][1]["text"] = '![예제](https://example.invalid/image) <b>글자</b> & "문자"'
        app = self.app(doc)
        self.assertNotIn("[", app.title[0].value)
        self.assertNotIn("<b>", app.markdown[-1].value)
        self.assertNotIn("![", app.markdown[-1].value)

    def test_invalid_files_are_not_rendered(self):
        for invalid in [{}, {"format": "charim/2"}]:
            app = self.app(invalid)
            self.assertEqual(len(app.error), 1)
            self.assertFalse(app.title)
            self.assertFalse(app.metric)

    def test_editor(self):
        app = AppTest.from_file(str(Path("steamlitapp.py").resolve()), default_timeout=15).run()
        self.assertFalse(app.exception)
        self.assertFalse(app.error)
        self.assertEqual(len(app.get("iframe")), 1)
