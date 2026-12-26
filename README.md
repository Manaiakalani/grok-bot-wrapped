<div align="center">
  <img src="docs/assets/logo.svg" alt="Grok Bot Wrapped logo" width="96" />
  <h1>Grok Bot Wrapped</h1>
  <p><strong>A year of your bots, told as a story.</strong></p>
  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3b1e8f" alt="License: MIT" /></a>
    <img src="https://img.shields.io/badge/python-3.9%2B-3b1e8f" alt="Python 3.9 or newer" />
    <a href="https://github.com/Manaiakalani/grok-bot-wrapped/actions/workflows/test.yml"><img src="https://github.com/Manaiakalani/grok-bot-wrapped/actions/workflows/test.yml/badge.svg" alt="Tests" /></a>
  </p>
  <p>
    <a href="https://manaiakalani.github.io/grok-bot-wrapped/">Live sample</a> &middot; <a href="#make-yours">Make yours</a> &middot; <a href="docs/schema.md">Schema</a> &middot; <a href="docs/motion.md">Motion and sound</a> &middot; <a href="#privacy">Privacy</a> &middot; <a href="#contributing">Contributing</a> &middot; <a href="#license">License</a>
  </p>
  <img src="docs/preview/hero.gif" alt="Rory Vale's Grok Bot Wrapped, from the title slide to the summary" width="360" />
</div>

**Grok Bot Wrapped is a free, privacy-first Spotify Wrapped-style year in review for your Grok Bot history.** Tap through the crew, the streak, the late nights, and the things you shipped. Every slide can be saved as a 1080×1920 card, a short GIF, or a video. The soundtrack is generated in the browser when you turn it on, and your chats never leave your computer. Try the [fictional live sample](https://manaiakalani.github.io/grok-bot-wrapped/).

**Tech stack:** Python 3.9+ standard library for the data builder and privacy checks, a single-file HTML/CSS/vanilla JS story page (Canvas 2D, Web Audio, localStorage), inlined fonts for offline use, and Playwright for browser/export tests and card rendering.

The sample is fiction. Rory Vale, Lumen, and the field guide are not a real account.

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
   python3 scripts/build_html.py data.json wrapped.html
   Tell me the path to wrapped.html. Do not upload data.json, wrapped.html, or the chat index anywhere.
```

### Or run it yourself

You need Python 3.9 or newer. The story itself is a web page, with no install.

```bash
git clone https://github.com/Manaiakalani/grok-bot-wrapped.git
cd grok-bot-wrapped
python3 scripts/build_data.py --year 2026 --name "Your Name" --tz America/Los_Angeles --out data.json
python3 scripts/build_html.py data.json wrapped.html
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

## Play screen

The story opens on a gate: **Press play on your year**.

![Press play on your year](docs/preview/play.png)

- **Play** starts the soundtrack and the slides together. Browsers will not start sound without that tap.
- **Play muted** runs the same timing with the speakers off. You can turn sound on later.
- Enter or Space on the gate is the same as Play.

Nothing is fetched. The music is synthesized in the page.

## Soundtrack

The score is an original 120 BPM sequencer in A minor, one chord per bar: A minor, F, C, G. A slide is four bars, eight seconds. The voices are a kick, clap, hats, a filtered saw bass, detuned chord stabs, a triangle arp, and a formant vocal lead that moves between vowel shapes. Each slide uses a different arrangement, from a soft pad on the title to a full groove on the wins and the summary.

Cuts land on the beat. A whoosh and a low impact mark the change, and the music ducks under them. The last beat before an automatic advance swells into a short riser. The four bars in the top bar are a live level meter while sound is on.

Press `M`, or the meter button, to mute. Hold a slide to pause; the bed drops quieter until you let go. `P` pauses autoplay. Sound never starts on its own, including when the system asks for reduced motion.

## How to move through it

- Tap the right side for the next slide, the left side for the previous one. Swipe works the same way. Arrow keys and Space do too. A tap cuts immediately and the shape wipe grows from where you touched.
- Autoplay waits for the next beat, so a slide never ends between kicks.
- **Save slide** downloads a 1080×1920 PNG in that slide’s palette, with the contour field behind the type. The chevron next to it saves a GIF or, where the browser can record, a short video of the card. **Save summary** is the closing card, framed like a trading card.
- `S` saves a PNG, `G` a GIF, `V` a video.
- Add `?slide=4&still=1` to open a slide with motion finished, and no play gate. Add `?card=4` or `?card=summary` for a bare share card. Add `?motion=reduce` for the reduced-motion cut.

Reduced motion, from the system setting, the customize panel, or that query, drops the wipes, the letter wave, the pulses, and the confetti. Slides crossfade, numbers appear whole, and the beat clock still keeps time. Sound still waits for a tap.

## Static cards

**View as cards** on the play screen, **Cards** in the top bar, or `?static=1` turns the story into a scrollable gallery. There is no animation and no audio. Each card is the share image, including the summary. Download one PNG, or **Download ZIP** for the set.

The same pictures can be written from the command line, with no window:

```bash
pip install playwright
playwright install chromium
python3 scripts/export_cards.py examples/sample-data.json out/cards
```

`out/cards` gets `01-intro.png`, one file per slide, and `summary.png`. Pass a `data.json` or an HTML file you already built.

## Customize

**Tune** opens a panel. The choices are a theme preset (Night, Tide, Ember, Dawn, Paper), light or dark, an accent color, a display font (Unbounded, Archivo Black, or Albert Sans), the name, title, and personality label, which slides appear and in what order, which stats sit on the summary card, the export shape (9:16, 1:1, or 16:9), soundtrack on or off, tempo (90, 120, or 150 BPM), a full, soft, or minimal arrangement, reduced motion, and whether the page opens as a story or as cards.

Apply stores them in this browser only (`localStorage`). **Export theme.json** downloads the same object. **Import** reads one back. A `theme` object inside `data.json` is the starting point. The page does not request `theme.json` on its own. To load one automatically, add `<link rel="wrapped-theme" href="theme.json">` and make sure that file exists. Anything you apply locally wins. See [examples/theme.example.json](examples/theme.example.json).

Headlines break between words. A word breaks internally only when that one word is wider than the line. Share cards are drawn at the export pixel size. 9:16, 1:1, and 16:9 each have their own layout.

## Time and money saved

The story can end, just before the summary, with an estimate of hours and money. It is labeled **Estimate**, and a **How we estimated** line lists the assumptions you wrote. Nothing here is measured from the chats. You supply the counts and the minutes.

Add a `savings` object to `data.json`, or copy the block in `examples/extra.example.json` and pass it with `--extra`. The shape is in [the schema](docs/schema.md). If you omit `time.hours`, the page adds `count × minutesEach / 60`. If you omit `money`, or turn **Show the money estimate** off in **Tune**, that half stays hidden. If `savings` is missing, the slide is not built.

**Tune** also edits the minutes for each line. Apply stores those overrides in this browser. The same panel can show or hide the slide, and can add **Hours saved** to the summary card. The card, the ZIP, and `scripts/export_cards.py` include the slide whenever the story does. The sample figures are fictional.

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

GitHub Actions builds `examples/sample-data.json` into one page and deploys it to GitHub Pages at [https://manaiakalani.github.io/grok-bot-wrapped/](https://manaiakalani.github.io/grok-bot-wrapped/).

Pages uses **GitHub Actions** as the source. Pushes to `main` publish the sample. The live page is the fictional story, with **Load data** still available so a visitor can try their own file. That file stays in their browser.

The Pages workflow also copies `robots.txt`, `sitemap.xml`, and `.github/social-preview.png` into `site/`, so the deployed sample has crawler rules, a sitemap for `https://manaiakalani.github.io/grok-bot-wrapped/`, and a 1280×640 Open Graph image. The template itself carries canonical, Open Graph, Twitter Card, and JSON-LD `WebApplication` metadata.

## Contributing

Issues and pull requests are welcome.

- Run `python3 -m unittest discover -s tests -v` before you open a PR.
- Do not commit a personal `data.json`, a chat export, or a screenshot of a real year.
- Keep the sample fictional. Regenerate it with `python3 scripts/build_sample.py` if you change the generator, then rebuild `examples/sample.html` with `scripts/build_html.py`.
- Fonts in `template/fonts/` are Unbounded and Albert Sans, under the SIL Open Font License. The license texts sit next to the files.

## License

[MIT](LICENSE) © 2026 Maximilian Stein
