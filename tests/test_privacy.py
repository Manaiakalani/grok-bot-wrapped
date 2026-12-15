"""Privacy guarantees for the local chat-index builder."""
from __future__ import annotations

import datetime as dt
import json
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_data import build  # noqa: E402
from privacy import audit, has_sensitive, phrase_allowed, scrub_text  # noqa: E402

SENTINEL = "swordfish-quarterly-roadmap-UNIQUE"
DENY = [
    "ada@example.com",
    "10.1.2.3",
    "10.0.0.8",
    "192.168.1.9",
    "db.internal",
    "localhost",
    "secret.example",
    "ghp_exampletokenvalue123456",
    SENTINEL,
    "password",
]


def _stamp(day: dt.date, hour: int = 12) -> int:
    when = dt.datetime(day.year, day.month, day.day, hour, tzinfo=dt.timezone.utc)
    return int(when.timestamp() * 1000)


class PrivacyTests(unittest.TestCase):
    def _box(self, root: Path) -> None:
        (root / "agents" / "lumen").mkdir(parents=True)
        (root / "agents" / "mailer").mkdir(parents=True)
        (root / "agents" / "lumen" / "profile.json").write_text(
            json.dumps({"name": "Lumen"}), encoding="utf-8"
        )
        (root / "agents" / "mailer" / "profile.json").write_text(
            json.dumps({"name": "Mailer ada@example.com"}), encoding="utf-8"
        )
        db = sqlite3.connect(root / "search-index.db")
        db.execute("create table messages (agent_id text, role text, timestamp_ms integer, body text)")
        db.execute("create table media (agent_id text, kind text, timestamp_ms integer)")
        day = dt.date(2026, 6, 2)
        rows = []
        shorts = ["ship it", "ok", "ping 10.1.2.3 please", "email ada@example.com now",
                  "open db.internal today", "localhost is down", "see https://secret.example/x now",
                  "token ghp_exampletokenvalue123456 here"]
        for text in shorts:
            for n in range(4):
                rows.append(("lumen", "user", _stamp(day, 15), text))
                day += dt.timedelta(days=1)
        long = (
            f"the password is {SENTINEL} and then a lot of private planning "
            "that should never be stored in the wrapped file at all"
        )
        for _ in range(4):
            rows.append(("lumen", "user", _stamp(day, 11), long))
            day += dt.timedelta(days=1)
        rows.append(("mailer", "assistant", _stamp(day, 9), f"reply mentioning {SENTINEL} and 192.168.1.9"))
        rows.append(("lumen", "user", _stamp(dt.date(2026, 3, 2), 2), "late night note"))
        db.executemany("insert into messages values (?,?,?,?)", rows)
        db.execute("insert into media values (?,?,?)", ("lumen", "image", _stamp(dt.date(2026, 6, 2))))
        db.commit()
        db.close()

    def test_scrub_and_phrase_rules(self):
        self.assertEqual(scrub_text("ping 10.0.0.8 please"), "ping please")
        self.assertEqual(scrub_text("mail ada@example.com today"), "mail today")
        self.assertNotIn("db.internal", scrub_text("open db.internal now"))
        self.assertFalse(has_sensitive("ship it"))
        self.assertTrue(phrase_allowed("ship it"))
        self.assertFalse(phrase_allowed("ping 10.1.2.3 please"))
        self.assertFalse(phrase_allowed("see db.internal host"))
        self.assertFalse(phrase_allowed(SENTINEL + " hidden message body"))

    def test_builder_emits_no_secrets_or_raw_messages(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._box(root)
            data = build(root, 2026, "Rory", "America/Los_Angeles", exclude=["Wrapped"])
        self.assertEqual(audit(data), [])
        blob = json.dumps(data)
        for needle in DENY:
            self.assertNotIn(needle, blob, needle)
        phrases = [item["text"] for item in data["phrases"]]
        self.assertIn("ship it", phrases)
        self.assertIn("ok", phrases)
        self.assertNotIn("body", data)
        self.assertGreater(data["totals"]["messages"], data["totals"]["userMessages"])
        self.assertEqual(data["schema"], "grok-bot-wrapped/v1")
        names = [bot["name"] for bot in data["bots"]]
        self.assertTrue(any(name.startswith("Mailer") for name in names))
        self.assertFalse(any("@" in name for name in names))
        self.assertEqual(data["totals"]["media"].get("image"), 1)

    def test_sample_dataset_is_fictional_and_clean(self):
        data = json.loads((ROOT / "examples" / "sample-data.json").read_text(encoding="utf-8"))
        self.assertEqual(audit(data), [])
        blob = json.dumps(data)
        self.assertNotIn("@", blob)
        self.assertEqual(data["owner"]["name"], "Rory Vale")
        self.assertNotEqual(data["totals"]["messages"], 12519)
        self.assertNotEqual(data["totals"]["userMessages"], 2598)
        self.assertIn("Lumen", blob)
        self.assertNotIn("http://", blob)
        self.assertNotIn("https://", blob)


if __name__ == "__main__":
    unittest.main()
