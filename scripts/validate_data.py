"""Light checks for a grok-bot-wrapped/v1 document."""
from __future__ import annotations

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
TOTAL_KEYS = [
    "botsOnBox",
    "botsWithHistory",
    "messages",
    "userMessages",
    "botMessages",
    "userWords",
    "activeDays",
    "userActiveDays",
    "longestStreakDays",
    "lateNightUserMessages",
    "weekendSharePct",
    "avgBotsPerActiveDay",
    "media",
]


def validate(data: dict) -> list[str]:
    problems: list[str] = []
    if not isinstance(data, dict):
        return ["root is not an object"]
    if data.get("schema") != "grok-bot-wrapped/v1":
        problems.append("schema must be grok-bot-wrapped/v1")
    if not isinstance(data.get("year"), int):
        problems.append("year must be an integer")
    owner = data.get("owner") or {}
    if not isinstance(owner, dict) or not str(owner.get("name") or "").strip():
        problems.append("owner.name is required")
    cov = data.get("coverage") or {}
    for key in ("from", "to", "timezone"):
        if not cov.get(key):
            problems.append(f"coverage.{key} is required")
    totals = data.get("totals") or {}
    for key in TOTAL_KEYS:
        if key not in totals:
            problems.append(f"totals.{key} is required")
    if totals.get("messages") != (totals.get("userMessages") or 0) + (totals.get("botMessages") or 0):
        problems.append("messages must equal userMessages + botMessages")
    bots = data.get("bots")
    if not isinstance(bots, list) or not bots:
        problems.append("bots must be a non-empty list")
    weekdays = data.get("weekdays") or []
    if [w.get("day") for w in weekdays] != WEEKDAYS:
        problems.append("weekdays must be Mon through Sun")
    hours = data.get("hours") or []
    if [h.get("hour") for h in hours] != list(range(24)):
        problems.append("hours must be 0 through 23")
    if not isinstance(data.get("daily"), list) or not data["daily"]:
        problems.append("daily must be a non-empty list")
    busiest = data.get("busiest") or {}
    for key in ("dayByUserMessages", "dayByAllMessages", "monthByUserMessages", "weekday", "peakHour", "mostBotsInOneDay"):
        if key not in busiest:
            problems.append(f"busiest.{key} is required")
    if "phrases" not in data or not isinstance(data["phrases"], list):
        problems.append("phrases must be a list")
    user_total = totals.get("userMessages") or 0
    if isinstance(data.get("daily"), list) and user_total:
        summed = sum(int(row.get("userMessages") or 0) for row in data["daily"])
        if summed != user_total:
            problems.append(f"daily userMessages sum {summed} != totals.userMessages {user_total}")
    if isinstance(hours, list) and user_total:
        summed = sum(int(h.get("userMessages") or 0) for h in hours)
        if summed != user_total:
            problems.append("hours do not sum to userMessages")
    if isinstance(weekdays, list) and user_total:
        summed = sum(int(w.get("userMessages") or 0) for w in weekdays)
        if summed != user_total:
            problems.append("weekdays do not sum to userMessages")
    months = data.get("months") or []
    if months and user_total:
        summed = sum(int(m.get("userMessages") or 0) for m in months)
        if summed != user_total:
            problems.append("months do not sum to userMessages")
        labels = [m.get("month") for m in months]
        if any(label not in MONTHS for label in labels):
            problems.append("unknown month label")
    return problems
