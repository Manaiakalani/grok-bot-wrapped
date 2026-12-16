# grok-bot-wrapped/v1

`data.json` is aggregates. It does not contain message transcripts. The only strings taken from what you typed are the short repeated phrases in `phrases`, and those are filtered.

Optional sections are omitted from the story when they are missing or empty. The GitHub slide, projects, wins, moments, and the time-and-money estimate appear only when their data is present.

| Field | Type | Notes |
|---|---|---|
| `schema` | string | Always `grok-bot-wrapped/v1` |
| `year` | number | Recap year |
| `owner.name` | string | Name on the title slide |
| `coverage.from`, `coverage.to` | `YYYY-MM-DD` | First and last dated message |
| `coverage.timezone` | string | IANA zone used for days and hours |
| `coverage.note` | string | Footer line, for example when history starts mid-year |
| `totals.botsOnBox` | number | Bot profiles found |
| `totals.botsWithHistory` | number | Bots with at least one message in the year |
| `totals.messages`, `userMessages`, `botMessages` | number | All messages, messages from you, replies |
| `totals.userWords` | number | Words in your messages |
| `totals.activeDays`, `userActiveDays` | number | Days with any message, and days you wrote |
| `totals.longestStreakDays`, `longestStreakFrom`, `longestStreakTo` | number, dates | Longest run of consecutive days you wrote |
| `totals.lateNightUserMessages` | number | Your messages from 00:00 to 04:59 |
| `totals.weekendSharePct` | number | Share of your messages on Saturday or Sunday |
| `totals.avgBotsPerActiveDay` | number | Distinct bots you messaged per active day |
| `totals.media` | object | Attachment counts by kind |
| `bots[]` | `{name, messages, userMessages}` | Top bots by total messages |
| `newBotsByMonth[]` | `{month, count}` | Bots by the month of their first message |
| `months[]` | `{month, userMessages, messages}` | Monthly activity |
| `weekdays[]` | `{day, userMessages}` | Monday through Sunday |
| `hours[]` | `{hour, userMessages}` | Hours 0 through 23 |
| `daily[]` | `{date, userMessages, messages}` | One row per day from January 1 through `coverage.to` |
| `busiest` | object | `dayByUserMessages`, `dayByAllMessages`, `monthByUserMessages`, `weekday`, `peakHour`, `mostBotsInOneDay` |
| `phrases[]` | `{text, count}` | Repeated short messages from you, four words or fewer |
| `github` | optional | `authoredMerged`, `dependabotMergedInOwnedRepos`, `authoredMergedByMonth[]`, `topRepo` |
| `routines` | optional | `confirmed[{name, bot, schedule}]`, `note` |
| `projects[]` | optional | `{name, bots[], detail, stat, statLabel}` |
| `wins[]` | optional | `{value, label, detail, source}` |
| `moments[]` | optional | `{title, text, date}` |
| `savings` | optional | An estimate of time and money. See below. The slide is hidden when this is missing or empty |

`scripts/build_data.py` checks this shape's privacy rules before it writes. `scripts/build_html.py` refuses to embed a file that fails them.

See `examples/sample-data.json` for a fictional document that passes the checks, and `examples/extra.example.json` plus `examples/github.example.json` for the optional sections.

## Optional `theme`

A `theme` object on the document, or a `theme.json` you import from **Tune**, changes presentation only. It is not required. The page also keeps a copy in `localStorage` when you use **Tune**. It does not fetch `theme.json` unless the page includes `<link rel="wrapped-theme" href="theme.json">`.

| Field | Notes |
|---|---|
| `preset` | `night`, `tide`, `ember`, `dawn`, or `paper` |
| `mode` | `dark` or `light` |
| `accent` | `#RRGGBB`, or empty to keep each slide’s own accent |
| `font` | `unbounded`, `archivo`, or `albert` |
| `displayName`, `title`, `personality` | Overrides. Empty means “use the data” or, for personality, “compute it” |
| `slides` | Ids to show, in order. Unknown ids are ignored |
| `summaryStats` | `bots`, `messages`, `you`, `streak`, `hours`, `words`, `days`, `prs`, `updates`. `hours` is “hours saved, estimated”, and it appears only when `savings` has time |
| `aspect` | `9:16`, `1:1`, or `16:9` |
| `sound` | `true` or `false` |
| `tempo` | Beats per minute, clamped to 70–160. The panel offers 90, 120, and 150 |
| `style` | `full`, `soft`, or `minimal` |
| `reduced` | Skip wipes, pulses, and count-up motion |
| `view` | `story` or `static` |

`examples/theme.example.json` is a full object. Strings in a theme are still scrubbed for emails, IP addresses, and hostnames when they pass through `build_data.py`.

## Optional `savings`

This is an estimate you write yourself. The builder does not invent hours from the chat index. Put it in `data.json`, or pass it through `--extra`.

```json
"savings": {
  "time": {
    "breakdown": [
      {"label": "Pages drafted", "count": 12, "minutesEach": 25}
    ]
  },
  "money": {
    "currency": "USD",
    "breakdown": [
      {"label": "A stand-in rate", "amount": 100}
    ]
  },
  "assumptions": [
    "Each page stands in for 25 minutes of drafting."
  ]
}
```

- `time.hours` is optional. When it is omitted, the total is `count × minutesEach / 60`, summed across `time.breakdown`.
- When `time.hours` is set and `breakdown` is empty, that number is the total.
- Leave `money` out, or turn it off in **Tune**, and the money half of the slide disappears.
- Leave `savings` out and the slide disappears.
- `assumptions` is a list of short single-line sentences. They show under **How we estimated**.
- **Tune** can change minutes-per-item. Those edits stay in this browser and override `minutesEach` for the total and the bars.
- The summary card can show **Hours saved** if you check that stat. It is off until you turn it on.

`examples/extra.example.json` has a starter block. The numbers in `examples/sample-data.json` are fictional.
