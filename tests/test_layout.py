"""Live story wrapping, the narrow top bar, and shaped share cards."""
from __future__ import annotations

import shutil
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

WORD_BREAKS = """() => {
  const bad = [];
  document.querySelectorAll('.slide.active h1 .kw, .slide.active h2 .kw, .slide.active .persona .kw').forEach(w => {
    const letters = [...w.querySelectorAll('.kc')];
    if (letters.length < 2) return;
    const tops = new Set(letters.map(el => Math.round(el.getBoundingClientRect().top)));
    if (tops.size < 2) return;
    const host = w.closest('h1,h2,.persona');
    const width = letters.reduce((sum, el) => sum + el.getBoundingClientRect().width, 0);
    if (width <= host.getBoundingClientRect().width + 2) bad.push(w.textContent);
  });
  return bad;
}"""

BRAND = """() => {
  const el = document.getElementById('brandtxt');
  const more = getComputedStyle(document.getElementById('morebtn')).display;
  const menu = getComputedStyle(document.getElementById('actionmenu')).display;
  return { text: el.textContent, overflow: el.scrollWidth - el.clientWidth, more, menu };
}"""


def _playwright_importable() -> bool:
    try:
        import playwright  # noqa: F401
        return True
    except ImportError:
        return False


class SavingsMathTests(unittest.TestCase):
    def test_sample_hours_come_from_the_breakdown(self):
        import json
        data = json.loads((ROOT / "examples" / "sample-data.json").read_text(encoding="utf-8"))
        time = data["savings"]["time"]
        self.assertNotIn("hours", time)
        hours = sum(row["count"] * row["minutesEach"] / 60 for row in time["breakdown"])
        money = sum(row["amount"] for row in data["savings"]["money"]["breakdown"])
        self.assertEqual(hours, 54)
        self.assertEqual(money, 1380)
        self.assertTrue(data["savings"]["assumptions"])


class LayoutRegressionTests(unittest.TestCase):
    def test_headlines_topbar_and_shaped_cards(self):
        if shutil.which("playwright") is None and not _playwright_importable():
            self.skipTest("playwright is not installed")
        from playwright.sync_api import sync_playwright
        from scripts.build_html import build

        html = Path(tempfile.mkdtemp(prefix="gbw-layout-")) / "wrapped.html"
        build(ROOT / "examples" / "sample-data.json", html)
        misses = []

        def note(response):
            if response.status == 404:
                misses.append(response.url)

        with sync_playwright() as play:
            browser = play.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 540, "height": 960})
            page.on("response", note)
            page.goto(html.resolve().as_uri() + "?still=1&slide=1", wait_until="load")
            page.wait_for_selector(".slide.active h1 .kw")
            ids = page.evaluate("() => window.WrappedApp.slideIds()")
            for slide_id in ("projects", "wins", "phrases", "moments", "persona", "savings", "summary"):
                page.evaluate("(i) => window.WrappedApp.go(i)", ids.index(slide_id))
                page.wait_for_timeout(40)
                broken = page.evaluate(WORD_BREAKS)
                self.assertEqual(broken, [], slide_id)
            summary = page.evaluate("() => document.querySelector('.slide.active').innerText")
            self.assertIn("Dependabot updates merged", summary)
            page.evaluate("(i) => window.WrappedApp.go(i)", ids.index("projects"))
            detail = page.evaluate("() => document.querySelector('.slide.active .pd').textContent")
            self.assertIn("illustrated pages", detail)
            page.evaluate("(i) => window.WrappedApp.go(i)", ids.index("savings"))
            page.wait_for_timeout(40)
            estimate = page.evaluate(
                """() => {
                  const view = window.WrappedSettings.savingsView(window.__wrappedData);
                  const text = document.querySelector('.slide.active').innerText;
                  return { hours: view.hours, money: view.money && view.money.amount, text: text, ids: window.WrappedApp.slideIds() };
                }"""
            )
            self.assertEqual(estimate["hours"], 54)
            self.assertEqual(estimate["money"], 1380)
            self.assertIn("how we estimated", estimate["text"].lower())
            self.assertIn("hours saved, an estimate", estimate["text"])
            self.assertLess(estimate["ids"].index("savings"), estimate["ids"].index("summary"))
            hidden = page.evaluate(
                """() => {
                  window.WrappedSettings.save({ showSavingsMoney: false });
                  const view = window.WrappedSettings.savingsView(window.__wrappedData);
                  const empty = window.WrappedSettings.savingsView({ totals: {} });
                  window.WrappedSettings.reset();
                  return { money: view.money, empty: empty };
                }"""
            )
            self.assertIsNone(hidden["money"])
            self.assertIsNone(hidden["empty"])
            self.assertEqual(page.evaluate(WORD_BREAKS), [])
            brand = page.evaluate(BRAND)
            self.assertLessEqual(brand["overflow"], 1, brand)
            self.assertNotEqual(brand["more"], "none")
            self.assertEqual(brand["menu"], "none")
            self.assertIn("Grok Bot Wrapped", brand["text"])
            phone = browser.new_page(viewport={"width": 390, "height": 844})
            phone.goto(html.resolve().as_uri() + "?still=1&slide=6&as=Alexandria%20Worthington-Cartographer", wait_until="load")
            phone.wait_for_selector(".slide.active h2 .kw")
            self.assertEqual(phone.evaluate(WORD_BREAKS), [])
            phone_brand = phone.evaluate(BRAND)
            self.assertLessEqual(phone_brand["overflow"], 1, phone_brand)
            shaped = page.evaluate(
                """async () => {
                  const out = {};
                  for (const aspect of ['1:1', '16:9']) {
                    const url = new URL(location.href);
                    url.searchParams.set('aspect', aspect);
                    history.replaceState(null, '', url);
                    const i = window.WrappedApp.slideIds().indexOf('projects');
                    const cv = await window.WrappedApp.drawCard(i);
                    const ctx = cv.getContext('2d');
                    const strip = ctx.getImageData(cv.width - 100, 30, 60, cv.height - 60).data;
                    let varied = 0;
                    for (let n = 0; n < strip.length; n += 48) {
                      const d = Math.abs(strip[n] - strip[0]) + Math.abs(strip[n + 1] - strip[1]) + Math.abs(strip[n + 2] - strip[2]);
                      if (d > 18) varied++;
                    }
                    const edge = ctx.getImageData(4, 4, 1, 1).data;
                    out[aspect] = { w: cv.width, h: cv.height, varied, edge: [edge[0], edge[1], edge[2]] };
                  }
                  return out;
                }"""
            )
            browser.close()
        self.assertEqual(misses, [])
        self.assertEqual((shaped["1:1"]["w"], shaped["1:1"]["h"]), (1080, 1080))
        self.assertEqual((shaped["16:9"]["w"], shaped["16:9"]["h"]), (1920, 1080))
        self.assertGreater(shaped["1:1"]["varied"], 8)
        self.assertGreater(shaped["16:9"]["varied"], 8)
        self.assertNotEqual(shaped["16:9"]["edge"], [10, 8, 24])


if __name__ == "__main__":
    unittest.main()
