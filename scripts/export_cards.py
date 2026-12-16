#!/usr/bin/env python3
"""Write one PNG per slide, plus summary.png, without a visible browser.

  python3 scripts/export_cards.py examples/sample-data.json out/cards
  python3 scripts/export_cards.py wrapped.html out/cards

Requires Playwright and Chromium (`pip install playwright && playwright install chromium`).
The page is opened headless. Nothing is shown on screen.
"""
from __future__ import annotations

import argparse
import base64
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))


def _html_for(source: Path) -> Path:
    if source.suffix.lower() in {".html", ".htm"}:
        return source
    from build_html import build

    tmp = Path(tempfile.mkdtemp(prefix="gbw-export-")) / "wrapped.html"
    build(source, tmp)
    return tmp


def export_cards(source: Path, out_dir: Path) -> list[Path]:
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        raise SystemExit("Playwright is not installed. Run: pip install playwright && playwright install chromium") from exc

    html = _html_for(source)
    out_dir.mkdir(parents=True, exist_ok=True)
    url = html.resolve().as_uri() + "?static=1&still=1&export=1"
    written: list[Path] = []
    with sync_playwright() as play:
        browser = play.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 480, "height": 860}, device_scale_factor=1)
        page.goto(url, wait_until="load")
        page.wait_for_function("() => window.__exportReady === true", timeout=120000)
        payloads = page.evaluate(
            """async () => {
              const out = [];
              for (const card of window.__exportBlobs) {
                const buf = await card.bytes;
                let binary = '';
                const chunk = 0x2000;
                for (let i = 0; i < buf.length; i += chunk) {
                  binary += String.fromCharCode.apply(null, buf.subarray(i, i + chunk));
                }
                out.push({ id: card.id, file: card.file, summary: !!card.summary, b64: btoa(binary) });
              }
              return out;
            }"""
        )
        browser.close()
    summary_bytes = None
    for card in payloads:
        raw = base64.b64decode(card["b64"])
        path = out_dir / card["file"]
        path.write_bytes(raw)
        written.append(path)
        if card.get("summary"):
            summary_bytes = raw
    if summary_bytes is None and written:
        summary_bytes = written[-1].read_bytes()
    if summary_bytes is not None:
        summary = out_dir / "summary.png"
        summary.write_bytes(summary_bytes)
        written.append(summary)
    return written


def main(argv=None) -> None:
    parser = argparse.ArgumentParser(description="Export Wrapped share cards headlessly.")
    parser.add_argument("source", help="data.json or a built HTML file")
    parser.add_argument("out", help="directory for PNG files")
    args = parser.parse_args(argv)
    paths = export_cards(Path(args.source), Path(args.out))
    print(f"wrote {len(paths)} files in {args.out}")


if __name__ == "__main__":
    main()
