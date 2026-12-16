#!/usr/bin/env python3
"""Write the fictional sample dataset. Safe to commit. Not anyone's real year.

  python3 scripts/build_sample.py
"""
from __future__ import annotations

import datetime as dt
import json
import math
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from privacy import audit  # noqa: E402
from validate_data import validate  # noqa: E402

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
YEAR = 2026
END = dt.date(2026, 12, 15)
STREAK_FROM = dt.date(2026, 11, 5)
BUSIEST = dt.date(2026, 10, 21)


def _days():
    cursor = dt.date(YEAR, 1, 1)
    while cursor <= END:
        yield cursor
        cursor += dt.timedelta(days=1)


def _user_count(day: dt.date, rng: random.Random) -> int:
    if day == BUSIEST:
        return 46
    if day == dt.date(2026, 11, 4):
        return 0
    if STREAK_FROM <= day <= END:
        return rng.randint(4, 13)
    if (day - dt.date(YEAR, 1, 1)).days % 16 == 0:
        return 0
    weekend = day.weekday() >= 5
    if day.month <= 2:
        bag = [0, 0, 0, 1, 1, 2] if weekend else [0, 0, 1, 2, 3, 4]
    elif day.month >= 9:
        bag = [0, 0, 1, 2, 3] if weekend else [0, 2, 4, 5, 7, 8, 9]
    else:
        bag = [0, 0, 1, 2] if weekend else [0, 1, 2, 3, 5, 6]
    return rng.choice(bag)


def _spread(total: int, weights: list[float]) -> list[int]:
    if total <= 0:
        return [0] * len(weights)
    raw = [weight * total for weight in weights]
    floors = [int(math.floor(value)) for value in raw]
    leftover = total - sum(floors)
    order = sorted(range(len(weights)), key=lambda i: raw[i] - floors[i], reverse=True)
    for index in order[:leftover]:
        floors[index] += 1
    return floors


def build() -> dict:
    rng = random.Random(2026)
    daily = []
    for day in _days():
        user = _user_count(day, rng)
        extra = 0 if user == 0 else rng.randint(1, 4)
        if user == 0 and day.weekday() < 5 and rng.random() < 0.12:
            extra = rng.randint(1, 3)
        daily.append(
            {
                "date": day.isoformat(),
                "userMessages": user,
                "messages": user + extra,
            }
        )
    user_total = sum(row["userMessages"] for row in daily)
    all_total = sum(row["messages"] for row in daily)
    by_date = {dt.date.fromisoformat(row["date"]): row for row in daily}

    hour_weights = []
    for hour in range(24):
        evening = math.exp(-((hour - 21) ** 2) / 10)
        morning = math.exp(-((hour - 10) ** 2) / 8)
        late = 0.35 if hour < 5 else 1
        hour_weights.append((0.35 + 8 * evening + 3.2 * morning) * late)
    weight_sum = sum(hour_weights)
    hour_weights = [weight / weight_sum for weight in hour_weights]
    hour_counts = _spread(user_total, hour_weights)
    hours = [{"hour": hour, "userMessages": hour_counts[hour]} for hour in range(24)]

    weekday_counts = [0] * 7
    month_user = [0] * 12
    month_all = [0] * 12
    for row in daily:
        day = dt.date.fromisoformat(row["date"])
        weekday_counts[day.weekday()] += row["userMessages"]
        month_user[day.month - 1] += row["userMessages"]
        month_all[day.month - 1] += row["messages"]
    weekdays = [{"day": WEEKDAYS[i], "userMessages": weekday_counts[i]} for i in range(7)]
    months = [
        {"month": MONTHS[i], "userMessages": month_user[i], "messages": month_all[i]}
        for i in range(12)
        if month_user[i] or month_all[i]
    ]

    active = [row for row in daily if row["messages"] > 0]
    user_days = [dt.date.fromisoformat(row["date"]) for row in daily if row["userMessages"] > 0]
    best = (0, None, None)
    run = 0
    start = None
    prev = None
    for day in user_days:
        if prev is not None and (day - prev).days == 1:
            run += 1
        else:
            run = 1
            start = day
        if run > best[0]:
            best = (run, start, day)
        prev = day

    bots = [
        {"name": "Lumen", "messages": 420, "userMessages": 180},
        {"name": "Harbor", "messages": 250, "userMessages": 90},
        {"name": "Quill", "messages": 210, "userMessages": 120},
        {"name": "Nimbus", "messages": 160, "userMessages": 70},
        {"name": "Pebble", "messages": 130, "userMessages": 60},
        {"name": "Kepler", "messages": 110, "userMessages": 40},
        {"name": "Juniper", "messages": 90, "userMessages": 50},
        {"name": "Sable", "messages": 70, "userMessages": 30},
        {"name": "Fable", "messages": 55, "userMessages": 28},
        {"name": "Atlas", "messages": 45, "userMessages": 22},
        {"name": "Marrow", "messages": 35, "userMessages": 16},
        {"name": "Drift", "messages": 25, "userMessages": 12},
    ]
    new_counts = {
        "Jan": 1, "Feb": 1, "Mar": 1, "Apr": 2, "May": 1, "Jun": 2,
        "Jul": 2, "Aug": 2, "Sep": 3, "Oct": 2, "Nov": 1, "Dec": 1,
    }
    github_months = [8, 12, 18, 22, 24, 28, 30, 26, 34, 48, 40, 22]
    assert sum(github_months) == 312

    weekend = sum(row["userMessages"] for row in daily if dt.date.fromisoformat(row["date"]).weekday() >= 5)
    late = sum(hours[hour]["userMessages"] for hour in range(5))
    peak_hour = max(range(24), key=lambda hour: hour_counts[hour])
    busiest_month = max(months, key=lambda month: month["userMessages"])["month"]
    busiest_weekday = max(weekdays, key=lambda item: item["userMessages"])["day"]

    data = {
        "schema": "grok-bot-wrapped/v1",
        "year": YEAR,
        "owner": {"name": "Rory Vale"},
        "coverage": {
            "from": "2026-01-06",
            "to": END.isoformat(),
            "timezone": "America/Los_Angeles",
            "note": "Sample story. Rory's history in this demo starts Jan 6, 2026.",
        },
        "totals": {
            "botsOnBox": 28,
            "botsWithHistory": 19,
            "messages": all_total,
            "userMessages": user_total,
            "botMessages": all_total - user_total,
            "userWords": user_total * 38,
            "activeDays": len(active),
            "userActiveDays": len(user_days),
            "longestStreakDays": best[0],
            "longestStreakFrom": best[1].isoformat(),
            "longestStreakTo": best[2].isoformat(),
            "lateNightUserMessages": late,
            "weekendSharePct": round(100 * weekend / user_total, 1),
            "avgBotsPerActiveDay": 3.4,
            "media": {
                "image": 88,
                "video": 24,
                "pdf": 17,
                "file": 31,
                "archive": 6,
                "document": 11,
                "table": 9,
                "markdown": 14,
                "text": 40,
            },
        },
        "bots": bots,
        "newBotsByMonth": [{"month": month["month"], "count": new_counts.get(month["month"], 0)} for month in months],
        "months": months,
        "weekdays": weekdays,
        "hours": hours,
        "daily": daily,
        "busiest": {
            "dayByUserMessages": {
                "date": BUSIEST.isoformat(),
                "userMessages": by_date[BUSIEST]["userMessages"],
                "topBots": ["Lumen", "Quill", "Harbor"],
            },
            "dayByAllMessages": {
                "date": max(daily, key=lambda row: row["messages"])["date"],
                "messages": max(row["messages"] for row in daily),
                "topBots": ["Harbor", "Lumen", "Nimbus"],
            },
            "monthByUserMessages": busiest_month,
            "weekday": busiest_weekday,
            "peakHour": peak_hour,
            "mostBotsInOneDay": {"date": "2026-11-18", "bots": 11},
        },
        "phrases": [
            {"text": "ship it", "count": 22},
            {"text": "on it", "count": 17},
            {"text": "looks good", "count": 14},
            {"text": "one more pass", "count": 11},
            {"text": "what changed", "count": 9},
            {"text": "nice work", "count": 7},
        ],
        "github": {
            "source": "Sample figures for the demo, shaped like scripts/github_stats.py output.",
            "authoredMerged": 312,
            "dependabotMergedInOwnedRepos": 540,
            "publicRepos": 14,
            "reposWithAuthoredMerges": 9,
            "reposNote": "Fictional sample. Not a live GitHub account.",
            "authoredMergedByMonth": [
                {"month": MONTHS[i], "count": github_months[i]} for i in range(12)
            ],
            "topRepo": {
                "name": "lantern-field-guide",
                "merged": 96,
                "note": "fictional sample repo",
            },
        },
        "routines": {
            "confirmed": [
                {"name": "Morning buoy check", "bot": "Harbor", "schedule": "Weekdays 8:00 AM PT"},
                {"name": "Trail map digest", "bot": "Juniper", "schedule": "Mondays 9:00 AM PT"},
                {"name": "Press night", "bot": "Quill", "schedule": "Thursdays 7:00 PM PT"},
            ],
            "note": "Fictional routines for the sample story.",
        },
        "projects": [
            {
                "name": "Lantern field guide",
                "bots": ["Lumen", "Quill"],
                "detail": "A pocket guide to night walks, drafted page by page with Lumen.",
                "stat": "48",
                "statLabel": "illustrated pages",
            },
            {
                "name": "Harbor weather buoys",
                "bots": ["Harbor", "Nimbus"],
                "detail": "Twelve small buoys reporting swell and wind back to the dock.",
                "stat": "12",
                "statLabel": "buoys reporting",
            },
            {
                "name": "Paper kite press",
                "bots": ["Quill", "Fable"],
                "detail": "A tiny seasonal journal. Issues laid out, proofed, and sent.",
                "stat": "36",
                "statLabel": "pages printed",
            },
            {
                "name": "Northwind trails",
                "bots": ["Juniper", "Atlas"],
                "detail": "Trail notes and mile markers for a ridge that did not have a map.",
                "stat": "128",
                "statLabel": "miles mapped",
            },
            {
                "name": "Glasshouse notes",
                "bots": ["Pebble", "Sable"],
                "detail": "A calm archive of clippings, sorted on Sunday evenings.",
                "stat": "64",
                "statLabel": "notes filed",
            },
            {
                "name": "Little orbit radio",
                "bots": ["Kepler", "Drift"],
                "detail": "Short episodes cut, scored, and queued for the weekend.",
                "stat": "18",
                "statLabel": "episodes cut",
            },
        ],
        "wins": [
            {"value": "312", "label": "pull requests merged", "detail": "Authored in the sample year. October was the busiest month.", "source": "sample"},
            {"value": "540", "label": "dependency updates merged", "detail": "A weekday pass kept the pile small.", "source": "sample"},
            {"value": "48", "label": "field guide pages", "detail": "Illustrated, then marked ready on a Tuesday.", "source": "sample"},
            {"value": "41", "label": "days in a row", "detail": "Nov 5 through Dec 15, still going in the story.", "source": "sample"},
            {"value": "12", "label": "weather buoys reporting", "detail": "The last one called home on a windy Thursday.", "source": "sample"},
            {"value": "18", "label": "radio episodes cut", "detail": "Little orbit radio, finished before the year turned.", "source": "sample"},
        ],
        "moments": [
            {"title": "The buoy that called home", "text": "Harbor's last buoy checked in after a week of silence.", "date": "Oct 21"},
            {"title": "Ship it, for real", "text": "The field guide's first full draft went out the door.", "date": "Nov 12"},
            {"title": "Forty-one and counting", "text": "The streak crossed a month and kept going to the last day.", "date": "Dec 15"},
        ],
        "savings": {
            "time": {
                "breakdown": [
                    {"label": "Field guide pages", "count": 48, "minutesEach": 25},
                    {"label": "Buoy checks drafted", "count": 120, "minutesEach": 6},
                    {"label": "Journal pages laid out", "count": 36, "minutesEach": 20},
                    {"label": "Trail notes written", "count": 40, "minutesEach": 15},
                ]
            },
            "money": {
                "currency": "USD",
                "breakdown": [
                    {"label": "Illustration passes", "amount": 960},
                    {"label": "Proofreading", "amount": 420},
                ],
            },
            "assumptions": [
                "Each illustrated page stands in for 25 minutes of drafting.",
                "A buoy check is about 6 minutes of notes.",
                "Journal pages take about 20 minutes to lay out.",
                "The dollar figures are a story device, not an invoice.",
            ],
        },
    }
    # Coverage.from is narrative; daily still starts Jan 1 so the year grid is complete.
    # Zero out user messages before the story's stated start so the note stays honest.
    for row in data["daily"]:
        if row["date"] < data["coverage"]["from"]:
            row["userMessages"] = 0
            row["messages"] = 0
    # Recompute aggregates that the zero-out changes.
    user_total = sum(row["userMessages"] for row in data["daily"])
    all_total = sum(row["messages"] for row in data["daily"])
    data["totals"]["userMessages"] = user_total
    data["totals"]["messages"] = all_total
    data["totals"]["botMessages"] = all_total - user_total
    data["totals"]["userWords"] = user_total * 38
    user_days = [dt.date.fromisoformat(row["date"]) for row in data["daily"] if row["userMessages"] > 0]
    data["totals"]["userActiveDays"] = len(user_days)
    data["totals"]["activeDays"] = sum(1 for row in data["daily"] if row["messages"] > 0)
    weekday_counts = [0] * 7
    month_user = [0] * 12
    month_all = [0] * 12
    for row in data["daily"]:
        day = dt.date.fromisoformat(row["date"])
        weekday_counts[day.weekday()] += row["userMessages"]
        month_user[day.month - 1] += row["userMessages"]
        month_all[day.month - 1] += row["messages"]
    data["weekdays"] = [{"day": WEEKDAYS[i], "userMessages": weekday_counts[i]} for i in range(7)]
    data["months"] = [
        {"month": MONTHS[i], "userMessages": month_user[i], "messages": month_all[i]}
        for i in range(12)
        if month_user[i] or month_all[i]
    ]
    data["newBotsByMonth"] = [
        {"month": month["month"], "count": new_counts.get(month["month"], 0)} for month in data["months"]
    ]
    # Hours were spread across the pre-trim total. Rescale to the trimmed total.
    old_hour_total = sum(item["userMessages"] for item in hours) or 1
    hours = [{"hour": item["hour"], "userMessages": item["userMessages"]} for item in hours]
    scaled = _spread(user_total, [item["userMessages"] / old_hour_total for item in hours])
    # Keep the evening peak obvious after rescaling.
    data["hours"] = [{"hour": hour, "userMessages": scaled[hour]} for hour in range(24)]
    peak_hour = max(range(24), key=lambda hour: data["hours"][hour]["userMessages"])
    data["totals"]["lateNightUserMessages"] = sum(data["hours"][hour]["userMessages"] for hour in range(5))
    weekend = sum(
        row["userMessages"] for row in data["daily"] if dt.date.fromisoformat(row["date"]).weekday() >= 5
    )
    data["totals"]["weekendSharePct"] = round(100 * weekend / max(1, user_total), 1)
    best = (0, None, None)
    run = 0
    start = None
    prev = None
    for day in user_days:
        if prev is not None and (day - prev).days == 1:
            run += 1
        else:
            run = 1
            start = day
        if run > best[0]:
            best = (run, start, day)
        prev = day
    data["totals"]["longestStreakDays"] = best[0]
    data["totals"]["longestStreakFrom"] = best[1].isoformat()
    data["totals"]["longestStreakTo"] = best[2].isoformat()
    data["busiest"]["monthByUserMessages"] = max(data["months"], key=lambda month: month["userMessages"])["month"]
    data["busiest"]["weekday"] = max(data["weekdays"], key=lambda item: item["userMessages"])["day"]
    data["busiest"]["peakHour"] = peak_hour
    data["busiest"]["dayByUserMessages"]["userMessages"] = by_date[BUSIEST]["userMessages"]
    busiest_all_row = max(data["daily"], key=lambda row: row["messages"])
    data["busiest"]["dayByAllMessages"] = {
        "date": busiest_all_row["date"],
        "messages": busiest_all_row["messages"],
        "topBots": ["Harbor", "Lumen", "Nimbus"],
    }
    # The win copy says 41 days. If the generator missed it, say the real number.
    streak_days = data["totals"]["longestStreakDays"]
    for win in data["wins"]:
        if win["label"] == "days in a row":
            win["value"] = str(streak_days)
            win["detail"] = (
                f"{best[1].strftime('%b')} {best[1].day} through "
                f"{best[2].strftime('%b')} {best[2].day}, still going in the story."
            )
    bot_messages = sum(bot["messages"] for bot in data["bots"])
    bot_user = sum(bot["userMessages"] for bot in data["bots"])
    if bot_messages > data["totals"]["messages"] or bot_user > data["totals"]["userMessages"]:
        raise SystemExit("sample bot counts exceed the year totals")
    problems = validate(data) + audit(data)
    if problems:
        raise SystemExit("sample failed checks:\n- " + "\n- ".join(problems))
    return data


def main() -> None:
    data = build()
    json_path = ROOT / "examples" / "sample-data.json"
    js_path = ROOT / "examples" / "sample-data.js"
    body = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
    json_path.write_text(body, encoding="utf-8")
    js = (
        "/* Generated by scripts/build_sample.py. Fictional demo data. */\n"
        "window.WRAPPED_SAMPLE = "
        + json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
    )
    js_path.write_text(js, encoding="utf-8")
    print(
        f"wrote {json_path.name} and {js_path.name} | "
        f"messages {data['totals']['messages']} | streak {data['totals']['longestStreakDays']} | "
        f"peak {data['busiest']['peakHour']}"
    )


if __name__ == "__main__":
    main()
