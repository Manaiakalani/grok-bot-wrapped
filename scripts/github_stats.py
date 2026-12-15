#!/usr/bin/env python3
"""Write github.json for Grok Bot Wrapped using the GitHub CLI.

Requires `gh` already authenticated (`gh auth status`). The script only reads
pull-request search results. It does not print tokens.

  python3 scripts/github_stats.py --year 2026 --out github.json
  python3 scripts/build_data.py --github github.json --out data.json
"""
from __future__ import annotations

import argparse
import calendar
import datetime as dt
import json
import shutil
import subprocess
from collections import Counter
from pathlib import Path

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def gh_json(args: list[str], runner=None):
    command = ["gh", *args]
    run = runner or subprocess.run
    proc = run(command, check=False, capture_output=True, text=True)
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "gh failed").strip()
        raise SystemExit(detail)
    try:
        return json.loads(proc.stdout or "null")
    except json.JSONDecodeError as exc:
        raise SystemExit(f"gh returned non-JSON output: {exc}") from exc


def search_count(query: str, runner=None) -> int:
    data = gh_json(
        ["api", "-X", "GET", "search/issues", "-f", f"q={query}", "-f", "per_page=1"],
        runner=runner,
    )
    return int((data or {}).get("total_count") or 0)


def search_items(query: str, pages: int = 5, runner=None) -> list[dict]:
    items: list[dict] = []
    for page in range(1, pages + 1):
        data = gh_json(
            [
                "api",
                "-X",
                "GET",
                "search/issues",
                "-f",
                f"q={query}",
                "-f",
                "per_page=100",
                "-f",
                f"page={page}",
                "-f",
                "sort=updated",
                "-f",
                "order=desc",
            ],
            runner=runner,
        )
        batch = (data or {}).get("items") or []
        items.extend(batch)
        if len(batch) < 100:
            break
    return items


def _range(year: int) -> str:
    return f"{year}-01-01..{year}-12-31"


def _month_range(year: int, month: int) -> str:
    last = calendar.monthrange(year, month)[1]
    return f"{year}-{month:02d}-01..{year}-{month:02d}-{last:02d}"


def _repo_name(item: dict) -> str:
    url = item.get("repository_url") or ""
    marker = "/repos/"
    if marker in url:
        return url.split(marker, 1)[1]
    return ""


def collect(login: str, year: int, public_repos: int, count_fn, items_fn) -> dict:
    merged_q = f"author:{login} is:pr is:merged merged:{_range(year)}"
    authored = count_fn(merged_q)
    by_month = []
    for month in range(1, 13):
        query = f"author:{login} is:pr is:merged merged:{_month_range(year, month)}"
        by_month.append({"month": MONTHS[month - 1], "count": count_fn(query)})
    dependabot_q = (
        f"author:app/dependabot is:pr is:merged merged:{_range(year)} user:{login}"
    )
    dependabot = count_fn(dependabot_q)
    if dependabot == 0:
        alt = f"author:dependabot[bot] is:pr is:merged merged:{_range(year)} user:{login}"
        dependabot = count_fn(alt)
    items = items_fn(merged_q)
    repos = Counter(name for name in (_repo_name(item) for item in items) if name)
    top_name, top_count = (repos.most_common(1)[0] if repos else ("", 0))
    capped = authored > len(items) and len(items) > 0
    note = (
        f"distinct repositories across the {len(items)} retrieved merged pull requests"
        + (" (search listings are capped, so this is a minimum)" if capped else "")
    )
    top = None
    if top_name:
        top = {
            "name": top_name.split("/")[-1],
            "merged": top_count,
            "note": "at least; counted across retrieved pull requests" if capped else "counted across retrieved pull requests",
        }
    return {
        "source": f"GitHub search API via gh CLI, pull requests merged in {year}",
        "authoredMerged": authored,
        "dependabotMergedInOwnedRepos": dependabot,
        "publicRepos": public_repos,
        "reposWithAuthoredMerges": len(repos),
        "reposNote": note,
        "authoredMergedByMonth": by_month,
        "topRepo": top,
    }


def main(argv=None) -> None:
    parser = argparse.ArgumentParser(description="Collect GitHub stats for Grok Bot Wrapped.")
    parser.add_argument("--year", type=int, default=dt.date.today().year)
    parser.add_argument("--login", default=None, help="GitHub login. Defaults to the authenticated gh user.")
    parser.add_argument("--out", default="github.json")
    parser.add_argument("--pages", type=int, default=5, help="Search pages to scan for the top repo (100 each)")
    args = parser.parse_args(argv)
    if shutil.which("gh") is None:
        raise SystemExit("GitHub CLI (gh) is not installed. Install it and run `gh auth login`, then try again.")
    user = gh_json(["api", "user"])
    login = args.login or user.get("login")
    if not login:
        raise SystemExit("Could not read the authenticated GitHub login from `gh api user`.")
    public_repos = int(user.get("public_repos") or 0)

    def count_fn(query: str) -> int:
        return search_count(query)

    def items_fn(query: str):
        return search_items(query, pages=max(1, args.pages))

    data = collect(login, args.year, public_repos, count_fn, items_fn)
    path = Path(args.out)
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    print(
        f"wrote {path} | {login} | merged {data['authoredMerged']} | "
        f"dependabot {data['dependabotMergedInOwnedRepos']}"
    )


if __name__ == "__main__":
    main()
