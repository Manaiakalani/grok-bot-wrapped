"""Schema, GitHub helper shaping, HTML inlining, and the GIF encoder."""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from github_stats import collect  # noqa: E402
from validate_data import validate  # noqa: E402
from build_html import build  # noqa: E402


class ToolTests(unittest.TestCase):
    def test_sample_validates_and_is_internally_consistent(self):
        data = json.loads((ROOT / "examples" / "sample-data.json").read_text(encoding="utf-8"))
        self.assertEqual(validate(data), [])
        self.assertEqual(sum(item["count"] for item in data["github"]["authoredMergedByMonth"]), 312)
        self.assertEqual(data["totals"]["longestStreakDays"], 41)
        self.assertGreaterEqual(data["totals"]["botsOnBox"], 25)

    def test_github_collect_shapes_the_schema(self):
        calls = []

        def count_fn(query: str) -> int:
            calls.append(query)
            if "author:app/dependabot" in query or "dependabot" in query:
                return 12
            if "merged:2026-11" in query:
                return 9
            if "merged:2026-" in query and len(query.split("merged:")[1]) < 20:
                return 2
            return 40

        def items_fn(query: str):
            return [
                {"repository_url": "https://api.github.com/repos/rory/lantern-field-guide"},
                {"repository_url": "https://api.github.com/repos/rory/lantern-field-guide"},
                {"repository_url": "https://api.github.com/repos/rory/paper-kite"},
            ]

        data = collect("rory", 2026, 3, count_fn, items_fn)
        self.assertEqual(data["authoredMerged"], 40)
        self.assertEqual(data["dependabotMergedInOwnedRepos"], 12)
        self.assertEqual(data["publicRepos"], 3)
        self.assertEqual(len(data["authoredMergedByMonth"]), 12)
        self.assertEqual(data["topRepo"]["name"], "lantern-field-guide")
        self.assertEqual(data["topRepo"]["merged"], 2)
        self.assertTrue(any("is:pr is:merged" in query for query in calls))

    def test_build_html_inlines_a_portable_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "wrapped.html"
            build(ROOT / "examples" / "sample-data.json", out)
            html = out.read_text(encoding="utf-8")
        self.assertNotIn("/*__WRAPPED_DATA__*/null", html)
        self.assertIn("Rory Vale", html)
        self.assertNotIn('src="js/', html)
        self.assertNotIn("sample-data.js", html)
        self.assertIn("data:font/woff2;base64,", html)
        self.assertNotIn("spotify", html.casefold())
        self.assertGreater(len(html), 50_000)

    def test_gif_encoder_decodes(self):
        node = subprocess.run(
            ["node", str(ROOT / "tests" / "gif_roundtrip.js")],
            check=False,
            capture_output=True,
            text=True,
        )
        self.assertEqual(node.returncode, 0, node.stderr or node.stdout)
        gif = ROOT / "tests" / "_tmp_roundtrip.gif"
        data = gif.read_bytes()
        gif.unlink(missing_ok=True)
        self.assertTrue(data.startswith(b"GIF89a"))
        self.assertGreater(len(data), 100)


if __name__ == "__main__":
    unittest.main()
