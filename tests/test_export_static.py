"""Headless static export writes a PNG for every slide and a summary image."""
from __future__ import annotations

import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def png_size(path: Path) -> tuple[int, int]:
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise AssertionError(f"{path.name} is not a PNG")
    return struct.unpack(">II", data[16:24])


class StaticExportTests(unittest.TestCase):
    def test_zip_roundtrip_header(self):
        script = ROOT / "template" / "js" / "zip.js"
        node = subprocess.run(
            ["node", "-e", "const {zipStore}=require(" + repr(str(script)) + "); const z=zipStore([{name:'a.txt', data:new Uint8Array([65,66]) }]); process.stdout.write(Buffer.from(z));"],
            check=False,
            capture_output=True,
        )
        self.assertEqual(node.returncode, 0, node.stderr.decode())
        blob = node.stdout
        self.assertTrue(blob.startswith(b"PK\x03\x04"))
        self.assertIn(b"a.txt", blob)
        self.assertIn(b"AB", blob)

    def test_export_cards_from_sample(self):
        if shutil.which("playwright") is None and not _playwright_importable():
            self.skipTest("playwright is not installed")
        out = Path(tempfile.mkdtemp(prefix="gbw-cards-"))
        proc = subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "export_cards.py"), str(ROOT / "examples" / "sample-data.json"), str(out)],
            check=False,
            capture_output=True,
            text=True,
            timeout=180,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr or proc.stdout)
        pngs = sorted(p for p in out.glob("*.png") if p.name != "summary.png")
        self.assertGreaterEqual(len(pngs), 10)
        self.assertTrue(any(path.name.endswith("-savings.png") for path in pngs), [path.name for path in pngs])
        summary = out / "summary.png"
        self.assertTrue(summary.is_file())
        width, height = png_size(summary)
        self.assertEqual((width, height), (1080, 1920))
        for path in pngs:
            self.assertGreater(path.stat().st_size, 1000)
            png_size(path)


def _playwright_importable() -> bool:
    try:
        import playwright  # noqa: F401
        return True
    except ImportError:
        return False


if __name__ == "__main__":
    unittest.main()
