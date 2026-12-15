# Grok Bot Wrapped

A year of your bots, told as a story.

Tap through the crew, the streak, the late nights, and the things you shipped. Every slide can be saved as a 1080×1920 card, a short GIF, or a video. The soundtrack is generated in the browser when you turn it on. Your chats never leave your computer.

**[Play the sample](https://manaiakalani.github.io/grok-bot-wrapped/)** · [Schema](docs/schema.md) · [Motion and sound](docs/motion.md)

The sample is fiction. Rory Vale, Lumen, and the field guide are not a real account.

![Rory Vale's Grok Bot Wrapped, from the title slide to the summary](docs/preview/hero.gif)

<p>
<img src="docs/preview/title.png" alt="Title slide: Rory Vale's Grok Bot Wrapped" width="220">
<img src="docs/preview/messages.png" alt="1,747 messages went back and forth" width="220">
<img src="docs/preview/summary.png" alt="Summary card: The Fleet Admiral" width="220">
</p>

## Make yours

### Paste this to your Grok Bot

```text
Build my Grok Bot Wrapped for this year.

Clone https://github.com/Manaiakalani/grok-bot-wrapped if you do not already have it.

1. From that repo, generate aggregates only. The index is read-only:
   python3 scripts/build_data.py --year 2026 --name "YOUR NAME" --tz "America/Los_Angeles" --out data.json
   Use my real name and IANA timezone. Pass --exclude for any bot that should not be counted.

2. If the gh CLI is already authenticated, also run:
   python3 scripts/github_stats.py --year 2026 --out github.json
   and re-run build_data.py with --github github.json.
   Optional curated projects, wins, moments, and routines: copy examples/extra.example.json, edit it, and pass --extra.

3. Do not add message text by hand. The script keeps message bodies out, except short repeated phrases, and it strips emails, IP addresses, and hostnames. Open data.json and delete any phrase or name I would not want on a share card.

4. Build one file and stop:
   python3 scripts/build_html.py data.json template/index.html wrapped.html
   Tell me the path to wrapped.html. Do not upload data.json, wrapped.html, or the chat index anywhere.
```

### Or run it yourself

You need Python 3.9 or newer. The story itself is a web page, with no install.

```bash
git clone https://github.com/Manaiakalani/grok-bot-wrapped.git
cd grok-bot-wrapped
python3 scripts/build_data.py --year 2026 --name "Your Name" --tz America/Los_Angeles --out data.json
python3 scripts/build_html.py data.json template/index.html wrapped.html
```

Open `wrapped.html`. It is one file: double-click it.

`build_data.py` reads `<root>/search-index.db` and `<root>/agents/*/profile.json`. The default root is `/home/box/agent-data`. Pass `--root` if your box stores them somewhere else. The database is opened read-only.

To preview without a build, open `examples/sample.html`, or serve the repo and open `template/index.html`. The template loads `data.json` beside it when a server can fetch it, then the fictional sample, and it always accepts a file from **Load data** or a drag onto the page.

### GitHub counts

Optional. Uses the `gh` CLI you have already logged into. It only reads pull-request search results.

```bash
python3 scripts/github_stats.py --year 2026 --out github.json
python3 scripts/build_data.py --github github.json --out data.json
```

The helper asks for pull requests you authored that merged in the year, counts them by month, and counts Dependabot merges in repositories you own. Search listings are capped, so the top repo is marked when the count is a minimum.

## How to watch it

- Tap the right side for the next slide, the left side for the previous one. Arrow keys work too. Hold to pause.
- The speaker starts off. Tap it, or **Tap for sound**, when you want the soundtrack. Press `M` to mute again. Nothing plays until you do.
- **Save slide** downloads a 1080×1920 PNG. The chevron next to it saves a GIF or, where the browser can record, a short video. **Save summary** is the last card.
- `S` saves a PNG, `G` a GIF, `V` a video. `P` or `Escape` pauses.
- Add `?slide=4&still=1` to open a slide with motion finished. Add `?card=4` or `?card=summary` for a bare share card.

If your system asks for reduced motion, autoplay starts paused, the blobs stay still, and the numbers do not count up. Sound still waits for a tap.

## Privacy

Everything runs locally. The page does not phone home. Saving a card, a GIF, or a video happens in the browser.

The builder is allowed to count messages. It is not allowed to keep them. Before it writes `data.json` it checks the result and refuses to write if the check fails.

Included:

- Counts, dates, hours, streaks, bot display names, and attachment counts.
- Up to eight short phrases you repeated at least three times. A phrase is four words or fewer, and it is dropped if it contains an email, IP address, hostname, URL, file path, long number, or token-like string.
- Optional sections you pass in yourself with `--extra` and `--github`. Those strings are scrubbed for emails, IP addresses, and hostnames too.

Not included:

- Message bodies, prompts, or transcripts.
- Multiline text.
- Anything the privacy check still flags.

Before you share a card, open `data.json` and read `phrases` and `bots`. Delete a line, or rerun with `--exclude Some Bot`. `data.json`, `github.json`, and `wrapped.html` are gitignored so a personal year is harder to commit by accident. The dataset in `examples/` is fictional on purpose.

## Data

The shape is [grok-bot-wrapped/v1](docs/schema.md). Personality titles such as The Fleet Admiral are computed from the totals when the page opens. They are not stored in the file.

## Project layout

```text
template/            story page, motion, soundtrack, export
examples/            fictional sample, and starter extra.json / github.json
scripts/build_data.py
scripts/build_html.py
scripts/github_stats.py
scripts/build_sample.py
docs/schema.md
docs/motion.md
tests/
```

Motion, the soundtrack, and clip export are built so a slide can be retuned without rewriting the page. The knobs are in [docs/motion.md](docs/motion.md).

## Publishing the sample

GitHub Actions builds `examples/sample-data.json` into one page and deploys it to GitHub Pages:

**https://manaiakalani.github.io/grok-bot-wrapped/**

The first time, open the repository’s Pages settings and choose **GitHub Actions** as the source. After that, pushes to `main` publish the sample. The live page is the fictional story, with **Load data** still available so a visitor can try their own file. That file stays in their browser.

## Contributing

Issues and pull requests are welcome.

- Run `python3 -m unittest discover -s tests -v` before you open a PR.
- Do not commit a personal `data.json`, a chat export, or a screenshot of a real year.
- Keep the sample fictional. Regenerate it with `python3 scripts/build_sample.py` if you change the generator, then rebuild `examples/sample.html` with `scripts/build_html.py`.
- Fonts in `template/fonts/` are Archivo Black and Albert Sans, under the SIL Open Font License. The license texts sit next to the files.

## License

[MIT](LICENSE) © 2026 Maximilian Stein
