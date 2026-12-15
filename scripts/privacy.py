"""Privacy filters for Grok Bot Wrapped.

Message bodies never leave the builder except as short repeated phrases.
Emails, IP addresses, URLs, and hostnames are removed from every string
the builder writes.
"""
from __future__ import annotations

import re
import unicodedata

INVISIBLE = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]")
MARKERS = re.compile(r"\[t\d+u\]|\[Sent from[^\]]*\]", re.I)

EMAIL = re.compile(
    r"(?i)(?<![A-Za-z0-9._%+-])[A-Za-z0-9](?:[A-Za-z0-9._%+-]{0,62}[A-Za-z0-9])?"
    r"@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
    r"(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+"
)

IPV4 = re.compile(
    r"\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d?\d)\b"
)

IPV6 = re.compile(
    r"(?i)(?<![A-Za-z0-9:])(?:[0-9a-f]{1,4}:){2,7}[0-9a-f]{0,4}(?![A-Za-z0-9:])"
    r"|(?<![A-Za-z0-9:])::(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4}(?![A-Za-z0-9:])"
)

URL = re.compile(r"(?i)\b(?:https?://|www\.)\S+")

LOCAL_HOST = re.compile(r"(?i)\blocalhost(?:\.localdomain)?\b")

_TLDS = (
    "com|net|org|io|dev|app|ai|sh|co|uk|us|ca|de|fr|nl|se|no|fi|au|nz|jp|"
    "xyz|me|tv|cc|gg|so|to|cloud|internal|local|lan|home|corp|localdomain|"
    "invalid|test|example|arpa|gov|edu|mil|int"
)
HOSTNAME = re.compile(
    rf"(?i)(?<![A-Za-z0-9@])(?:[a-z0-9](?:[a-z0-9-]{{0,61}}[a-z0-9])?\.)+(?:{_TLDS})\b"
)
# Three or more labels, even with an uncommon suffix: a.b.example
MULTI_LABEL = re.compile(
    r"(?i)(?<![A-Za-z0-9@])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){2,}[a-z]{2,}\b"
)

SECRET = re.compile(
    r"(?i)\b(?:sk|pk|ghp|gho|ghu|ghs|github_pat|xox[baprs]|AKIA|ASIA|ya29)"
    r"[A-Za-z0-9_\-]{8,}\b|\b[A-Fa-f0-9]{32,}\b"
)

PATH = re.compile(r"(?:(?:/|\\)[\w.-]+){2,}|[A-Za-z]:\\")
LONG_DIGITS = re.compile(r"\d{3,}")

SENSITIVE = (EMAIL, IPV4, IPV6, URL, LOCAL_HOST, HOSTNAME, MULTI_LABEL, SECRET, PATH)

FORBIDDEN_KEYS = {
    "body",
    "message",
    "messages_text",
    "prompt",
    "raw",
    "transcript",
    "content",
}


def normalize_phrase(text: str) -> str:
    text = unicodedata.normalize("NFKC", text or "")
    text = INVISIBLE.sub("", text)
    text = MARKERS.sub(" ", text)
    text = text.strip().lower()
    text = text.strip(" \t\"'`“”‘’.,!?;:()[]{}<>")
    text = re.sub(r"\s+", " ", text)
    return text


def has_sensitive(text: str) -> bool:
    return any(rx.search(text or "") for rx in SENSITIVE)


def scrub_text(text: str) -> str:
    """Drop emails, IPs, URLs, hostnames, and token-like strings."""
    if text is None:
        return ""
    out = unicodedata.normalize("NFKC", str(text))
    out = INVISIBLE.sub("", out)
    for rx in (URL, EMAIL, SECRET, IPV4, IPV6, LOCAL_HOST, HOSTNAME, MULTI_LABEL):
        out = rx.sub("", out)
    out = re.sub(r"[ \t]{2,}", " ", out)
    out = re.sub(r"\s+([,.;:])", r"\1", out)
    out = re.sub(r"\(\s*\)", "", out)
    return out.strip(" \t-–—,;")


def phrase_allowed(text: str) -> bool:
    if not text or has_sensitive(text) or LONG_DIGITS.search(text) or PATH.search(text):
        return False
    words = text.split()
    if not (1 <= len(words) <= 4) or len(text) > 40:
        return False
    if not re.search(r"[a-z]", text):
        return False
    if scrub_text(text) != text:
        return False
    return True


def scrub_tree(value):
    """Recursively scrub every string. Drop forbidden keys."""
    if isinstance(value, dict):
        cleaned = {}
        for key, item in value.items():
            if str(key).lower() in FORBIDDEN_KEYS:
                continue
            cleaned[key] = scrub_tree(item)
        return cleaned
    if isinstance(value, list):
        return [scrub_tree(item) for item in value]
    if isinstance(value, str):
        return scrub_text(value)
    return value


def audit(data: dict) -> list[str]:
    """Return human-readable problems. Empty means the document is safe to write."""
    problems: list[str] = []

    def walk(node, path: str) -> None:
        if isinstance(node, dict):
            for key, item in node.items():
                if str(key).lower() in FORBIDDEN_KEYS:
                    problems.append(f"{path}{key}: forbidden field")
                walk(item, f"{path}{key}.")
        elif isinstance(node, list):
            for i, item in enumerate(node):
                walk(item, f"{path}{i}.")
        elif isinstance(node, str):
            if has_sensitive(node):
                problems.append(f"{path[:-1]}: sensitive text")
            if "\n" in node:
                problems.append(f"{path[:-1]}: multiline text")

    walk(data, "")
    for i, phrase in enumerate(data.get("phrases") or []):
        text = phrase.get("text") if isinstance(phrase, dict) else None
        if not isinstance(text, str) or not phrase_allowed(text):
            problems.append(f"phrases.{i}: not a safe short phrase")
    return problems
