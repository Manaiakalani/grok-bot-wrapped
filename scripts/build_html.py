#!/usr/bin/env python3
"""Inline data, scripts, styles, and fonts into one HTML file.

  python3 scripts/build_html.py data.json wrapped.html
  python3 scripts/build_html.py examples/sample-data.json site/index.html

The result opens from a double-click. Nothing is fetched at runtime.
"""
from __future__ import annotations

import base64
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = ROOT / "template"
MARKER = "/*__WRAPPED_DATA__*/null"
FONT_URL = re.compile(r"url\((['\"]?)fonts/([^)'\"]+)\1\)")
HREF_CSS = re.compile(r"<link rel=\"stylesheet\" href=\"([^\"]+)\">")
SCRIPT_SRC = re.compile(r"<script src=\"([^\"]+)\"></script>")
SAMPLE_SRC = re.compile(r"<script src=\"\.\./examples/sample-data\.js\"></script>\s*")


def _load_data(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    sys.path.insert(0, str(ROOT / "scripts"))
    from privacy import audit
    from validate_data import validate

    problems = validate(data) + audit(data)
    if problems:
        raise SystemExit("Refusing to embed data:\n- " + "\n- ".join(problems))
    return data


def _inline_fonts(css: str) -> str:
    def repl(match: re.Match) -> str:
        name = match.group(2)
        font = TEMPLATE / "fonts" / name
        if not font.is_file():
            raise SystemExit(f"Missing font file template/fonts/{name}")
        encoded = base64.b64encode(font.read_bytes()).decode("ascii")
        return f"url('data:font/woff2;base64,{encoded}')"

    return FONT_URL.sub(repl, css)


def build(data_path: Path, out_path: Path, template_dir: Path = TEMPLATE) -> None:
    data = _load_data(data_path)
    html = (template_dir / "index.html").read_text(encoding="utf-8")
    html = SAMPLE_SRC.sub("", html)

    def css_repl(match: re.Match) -> str:
        css_path = template_dir / match.group(1)
        css = _inline_fonts(css_path.read_text(encoding="utf-8"))
        return "<style>\n" + css + "\n</style>"

    html = HREF_CSS.sub(css_repl, html)

    def script_repl(match: re.Match) -> str:
        src = match.group(1)
        if src.startswith(".."):
            return ""
        body = (template_dir / src).read_text(encoding="utf-8")
        if "</script" in body.lower():
            raise SystemExit(f"{src} contains a script end tag and cannot be inlined safely")
        return "<script>\n" + body + "\n</script>"

    html = SCRIPT_SRC.sub(script_repl, html)
    if MARKER not in html:
        raise SystemExit("template marker not found")
    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    html = html.replace(MARKER, blob, 1)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(html, encoding="utf-8")
    print(f"wrote {out_path} ({out_path.stat().st_size} bytes)")


def main(argv=None) -> None:
    args = list(sys.argv[1:] if argv is None else argv)
    if len(args) != 2:
        raise SystemExit("usage: python3 scripts/build_html.py data.json wrapped.html")
    build(Path(args[0]), Path(args[1]))


if __name__ == "__main__":
    main()
