# Motion, sound, and clips

The story is data, and the way it moves is data too. A later design pass can retune any slide without rewriting the shell. Three objects are attached to `window` once the template loads.

## Timelines

`WrappedMotion.timelines` maps a slide id (`intro`, `crew`, `messages`, `persona`, `summary`, …) to:

| Field | Meaning |
|---|---|
| `enter` | Milliseconds of the entrance. Count-ups, bars, and the clip export use this. |
| `hold` | How long the slide rests before autoplay advances. |
| `exit` | Crossfade out, in milliseconds. |
| `beats` | When the soundtrack is playing, autoplay waits for the next beat if it is close. |
| `confetti` | Burst on enter, and in the clip export. |
| `pulse` | Let the background blobs answer the kick drum. |
| `cues` | Entrance cues. If omitted, a shared default is used. |

A cue is `{ target, at, dur, stagger, y, kinetic, pop }`.

`target` matches a `data-anim` attribute on the slide: `kicker`, `title`, `hero`, `lead`, or `body`. `kinetic` splits the title into words. `pop` scales the hero number in. `stagger` delays each word, card, or row.

```js
WrappedMotion.register("intro", {
  enter: 1200,
  hold: 6200,
  exit: 420,
  beats: true,
  cues: [
    { target: "kicker", at: 40, dur: 460, y: 12 },
    { target: "title", at: 140, dur: 820, kinetic: true, stagger: 90 },
    { target: "lead", at: 620, dur: 520, y: 18 }
  ]
});
```

`prefers-reduced-motion` skips movement, count-up animation, confetti, and beat pulses. Autoplay starts paused. The slides are still there.

The background is an SVG blob field (`WrappedMotion.mountField`). Radii morph over time, the pointer shifts them slightly, and a beat adds a short pulse.

## Soundtrack

`WrappedAudio` is a Web Audio graph. Nothing is sampled and nothing is recorded music: kicks, hats, a soft chord, and a short pentatonic motif are scheduled from oscillators and noise. It starts muted because browsers block autoplay. The speaker button, the “Tap for sound” chip, and the `M` key call `unlock()` or `toggle()`.

Per-slide motifs live in `WrappedAudio.cues`:

```js
WrappedAudio.register("wins", { root: 261.63, semis: [0, 7, 12, 19] });
```

`root` is a frequency in hertz. `semis` are semitone offsets played as a short pluck when the slide opens, on top of a noise whoosh. The bed is 96 BPM. `onBeat(fn)` fires on each kick so motion can lock to it. While the soundtrack is muted, the scheduler does not run.

Reduced motion does not pulse the blobs. Sound still waits for an explicit tap.

## Clips

`WrappedExport` paints with the same card renderer the PNG uses.

| Call | Result |
|---|---|
| `savePng(index)` | 1080×1920 PNG, settled frame |
| `saveGif(index)` | About 2.2s, 540×960, 12 fps, dithered GIF |
| `saveVideo(index)` | About 3s, 720×1280, WebM or MP4 when `MediaRecorder` supports it |

`time` passed to the painter runs from 0 through the entrance. `Infinity` is the settled card. The Save slide button writes a PNG. The chevron next to it offers the GIF and the video. On phones, the clip opens in a dialog with a real Download link so the save survives the browser’s gesture rules.

Headless stills: open `?slide=4&still=1`. A share card with no chrome: `?card=4` or `?card=summary`.
