#!/usr/bin/env python3
"""Build a grok-bot-wrapped/v1 data.json from a Grok Bot box's local chat index.

Reads (read-only):
  <root>/search-index.db          tables: messages, media
  <root>/agents/*/profile.json    bot display names

Writes aggregates only. Message text is counted, then discarded, except short
repeated phrases that survive the privacy filter. Emails, IP addresses, URLs,
and hostnames are stripped from every string in the output.

Usage:
  python3 scripts/build_data.py --year 2026 --name "Your Name" \\
      --tz America/Los_Angeles --out data.json
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sqlite3
import sys
from collections import Counter, defaultdict
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

sys.path.insert(0, str(Path(__file__).resolve().parent))
from privacy import audit, normalize_phrase, phrase_allowed, scrub_text, scrub_tree  # noqa: E402

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def _load_names(root: Path) -> dict[str, str]:
    names: dict[str, str] = {}
    agents = root / "agents"
    if not agents.is_dir():
        return names
    for profile in agents.glob("*/profile.json"):
        agent_id = profile.parent.name
        try:
            raw = json.loads(profile.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        names[agent_id] = scrub_text(str(raw.get("name") or "Unnamed bot")) or "Unnamed bot"
    return names


def _connect(db_path: Path) -> sqlite3.Connection:
    if not db_path.is_file():
        raise SystemExit(f"No search index at {db_path}. Pass --root if your box stores it elsewhere.")
    return sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)


def _rows(conn, names, year, tz, exclude):
    try:
        fetched = conn.execute("select agent_id, role, timestamp_ms, body from messages")
    except sqlite3.Error as exc:
        raise SystemExit(f"Could not read the messages table: {exc}") from exc
    rows = []
    for agent_id, role, ts, body in fetched:
        when = dt.datetime.fromtimestamp((ts or 0) / 1000, tz)
        name = names.get(agent_id, "Deleted bot")
        if when.year != year or name.casefold() in exclude:
            continue
        rows.append((str(agent_id), name, str(role or ""), when, body or ""))
    return rows


def _media(conn, names, year, tz, exclude):
    counts: Counter = Counter()
    try:
        fetched = conn.execute("select agent_id, kind, timestamp_ms from media")
    except sqlite3.Error:
        return {}
    for agent_id, kind, ts in fetched:
        when = dt.datetime.fromtimestamp((ts or 0) / 1000, tz)
        name = names.get(agent_id, "Deleted bot")
        if when.year == year and name.casefold() not in exclude:
            counts[str(kind or "file")] += 1
    return dict(counts)


def _streak(days):
    ordered = sorted(days)
    best = (0, None, None)
    cur = 0
    start = None
    prev = None
    for day in ordered:
        if prev is not None and (day - prev).days == 1:
            cur += 1
        else:
            cur = 1
            start = day
        if cur > best[0]:
            best = (cur, start, day)
        prev = day
    return best


def _phrases(users):
    counts: Counter = Counter()
    for _agent, _name, _role, _when, body in users:
        text = normalize_phrase(body)
        if phrase_allowed(text):
            counts[text] += 1
    return [{"text": text, "count": count} for text, count in counts.most_common(24) if count >= 3][:8]


def _pretty_date(when: dt.datetime) -> str:
    return f"{when.strftime('%b')} {when.day}, {when.year}"


def build(root, year, name, tz_name, exclude=None, github_path=None, extra_path=None) -> dict:
    root = Path(root)
    try:
        tz = ZoneInfo(tz_name)
    except ZoneInfoNotFoundError as exc:
        raise SystemExit(f"Unknown timezone {tz_name}. Use an IANA name like America/Los_Angeles.") from exc
    excluded = {item.casefold() for item in (exclude or [])}
    names = _load_names(root)
    conn = _connect(root / "search-index.db")
    try:
        rows = _rows(conn, names, year, tz, excluded)
        media = _media(conn, names, year, tz, excluded)
    finally:
        conn.close()
    if not rows:
        raise SystemExit(f"No {year} messages under {root}. Nothing to wrap.")

    users = [row for row in rows if row[2] == "user"]
    if not users:
        raise SystemExit("The index has bot replies but no messages from you in that year.")
    first = min(row[3] for row in rows)
    last = max(row[3] for row in rows)

    per = defaultdict(lambda: {"messages": 0, "userMessages": 0})
    for agent_id, bot_name, role, _when, _body in rows:
        slot = per[(agent_id, bot_name)]
        slot["messages"] += 1
        if role == "user":
            slot["userMessages"] += 1
    name_count = Counter(bot_name for (_agent, bot_name) in per)
    seen: Counter = Counter()
    bots = []
    for (agent_id, bot_name), counts in sorted(per.items(), key=lambda kv: (-kv[1]["messages"], kv[0][1])):
        label = bot_name
        if name_count[bot_name] > 1:
            seen[bot_name] += 1
            label = f"{bot_name} ({seen[bot_name]})"
        bots.append({"name": label, "messages": counts["messages"], "userMessages": counts["userMessages"]})

    by_month_user = Counter(row[3].month for row in users)
    by_month_all = Counter(row[3].month for row in rows)
    months = [
        {
            "month": MONTHS[month - 1],
            "userMessages": by_month_user.get(month, 0),
            "messages": by_month_all.get(month, 0),
        }
        for month in range(first.month, last.month + 1)
    ]
    weekday_counts = Counter(row[3].weekday() for row in users)
    weekdays = [{"day": WEEKDAYS[i], "userMessages": weekday_counts.get(i, 0)} for i in range(7)]
    hour_counts = Counter(row[3].hour for row in users)
    hours = [{"hour": hour, "userMessages": hour_counts.get(hour, 0)} for hour in range(24)]

    day_user = Counter(row[3].date() for row in users)
    day_all = Counter(row[3].date() for row in rows)
    day_bots = defaultdict(set)
    for row in users:
        day_bots[row[3].date()].add(row[0])
    daily = []
    cursor = dt.date(year, 1, 1)
    while cursor <= last.date():
        daily.append(
            {
                "date": cursor.isoformat(),
                "userMessages": day_user.get(cursor, 0),
                "messages": day_all.get(cursor, 0),
            }
        )
        cursor += dt.timedelta(days=1)

    streak_len, streak_from, streak_to = _streak(day_user.keys())
    busiest_user = max(day_user.items(), key=lambda kv: kv[1])
    busiest_all = max(day_all.items(), key=lambda kv: kv[1])

    def top_bots_on(day):
        counts = Counter(row[1] for row in rows if row[3].date() == day)
        return [bot for bot, _count in counts.most_common(3)]

    most_bots = max(day_bots.items(), key=lambda kv: len(kv[1]))
    first_seen = {}
    for row in rows:
        if row[0] not in first_seen or row[3] < first_seen[row[0]]:
            first_seen[row[0]] = row[3]
    new_by_month = Counter(MONTHS[when.month - 1] for when in first_seen.values())
    late = sum(1 for row in users if row[3].hour < 5)
    weekend = sum(1 for row in users if row[3].weekday() >= 5)
    bots_on_box = sum(1 for bot_name in names.values() if bot_name.casefold() not in excluded)

    data = {
        "schema": "grok-bot-wrapped/v1",
        "year": year,
        "owner": {"name": scrub_text(name) or "You"},
        "coverage": {
            "from": first.date().isoformat(),
            "to": last.date().isoformat(),
            "timezone": tz_name,
            "note": f"Chat history available on this computer starts {_pretty_date(first)}.",
        },
        "totals": {
            "botsOnBox": bots_on_box,
            "botsWithHistory": len(per),
            "messages": len(rows),
            "userMessages": len(users),
            "botMessages": len(rows) - len(users),
            "userWords": sum(len(row[4].split()) for row in users),
            "activeDays": len(day_all),
            "userActiveDays": len(day_user),
            "longestStreakDays": streak_len,
            "longestStreakFrom": streak_from.isoformat() if streak_from else None,
            "longestStreakTo": streak_to.isoformat() if streak_to else None,
            "lateNightUserMessages": late,
            "weekendSharePct": round(100 * weekend / max(1, len(users)), 1),
            "avgBotsPerActiveDay": round(sum(len(v) for v in day_bots.values()) / max(1, len(day_bots)), 1),
            "media": media,
        },
        "bots": bots[:12],
        "newBotsByMonth": [{"month": month["month"], "count": new_by_month.get(month["month"], 0)} for month in months],
        "months": months,
        "weekdays": weekdays,
        "hours": hours,
        "daily": daily,
        "busiest": {
            "dayByUserMessages": {
                "date": busiest_user[0].isoformat(),
                "userMessages": busiest_user[1],
                "topBots": top_bots_on(busiest_user[0]),
            },
            "dayByAllMessages": {
                "date": busiest_all[0].isoformat(),
                "messages": busiest_all[1],
                "topBots": top_bots_on(busiest_all[0]),
            },
            "monthByUserMessages": max(months, key=lambda month: month["userMessages"])["month"],
            "weekday": max(weekdays, key=lambda item: item["userMessages"])["day"],
            "peakHour": max(hours, key=lambda item: item["userMessages"])["hour"],
            "mostBotsInOneDay": {"date": most_bots[0].isoformat(), "bots": len(most_bots[1])},
        },
        "phrases": _phrases(users),
    }
    if github_path:
        data["github"] = json.loads(Path(github_path).read_text(encoding="utf-8"))
    if extra_path:
        extra = json.loads(Path(extra_path).read_text(encoding="utf-8"))
        if not isinstance(extra, dict):
            raise SystemExit("--extra must be a JSON object of curated sections")
        for key, value in extra.items():
            if key in {"schema", "year", "owner", "totals", "phrases", "daily", "hours", "weekdays"}:
                continue
            data[key] = value
    data = scrub_tree(data)
    data["phrases"] = [item for item in data.get("phrases") or [] if phrase_allowed(item.get("text", ""))]
    problems = audit(data)
    if problems:
        raise SystemExit("Refusing to write data that failed the privacy check:\n- " + "\n- ".join(problems))
    return data


def write_data(data: dict, out_path: Path) -> None:
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = out_path.with_suffix(out_path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    os.replace(tmp, out_path)


def main(argv=None) -> None:
    parser = argparse.ArgumentParser(description="Build Grok Bot Wrapped data.json from a local chat index.")
    parser.add_argument("--root", default="/home/box/agent-data", help="Grok Bot agent-data directory")
    parser.add_argument("--year", type=int, default=2026)
    parser.add_argument("--name", default="You", help="Name shown on the title slide")
    parser.add_argument("--tz", default="America/Los_Angeles", help="IANA timezone for days and hours")
    parser.add_argument("--exclude", nargs="*", default=["Wrapped"], help="Bot names to leave out")
    parser.add_argument("--github", default=None, help="Optional github.json from scripts/github_stats.py")
    parser.add_argument("--extra", default=None, help="Optional curated projects, wins, moments, routines, savings")
    parser.add_argument("--out", default="data.json")
    args = parser.parse_args(argv)
    data = build(args.root, args.year, args.name, args.tz, args.exclude, args.github, args.extra)
    write_data(data, Path(args.out))
    totals = data["totals"]
    print(
        f"wrote {args.out} | messages {totals['messages']} | "
        f"from you {totals['userMessages']} | bots {totals['botsWithHistory']} | "
        f"phrases {len(data['phrases'])}"
    )


if __name__ == "__main__":
    main()
