# Motion, sound, and the play screen

The story is one clock. Tempo is 120 BPM: a beat is 500 ms, a bar is 2 seconds, and a slide is four bars. Autoplay cuts on the next beat after those eight seconds. A tap, swipe, or key cuts immediately, and the wipe grows from the pointer.

## Play screen

`#gate` covers the story until a gesture. **Play** resumes the audio context, starts the sequencer, and opens the first slide with sound. **Play muted** does the same with the master gain at zero. Enter or Space on the gate counts as Play. `?still=1`, `?slide=`, `?card=`, and `?nogate` skip the gate for screenshots and headless export.

## What moves

| Moment | What you see |
|---|---|
| Wipe | An organic blob in the next slide’s accent covers the stage, then shrinks away to reveal it. |
| Headlines | Each letter rises out of a mask, 45 ms apart. Accent words keep a small sine-wave bob once the slide has settled. |
| Numbers | Scale in from 0.7 and count up over 1.3 seconds. |
| Rows and bars | Staggered by a sixteenth note. Bars grow from the left. |
| Background | A topographic contour field, two or three morphing blobs, and a motif that changes with the slide (rings, waves, a clock, a burst). Downbeats push a pulse ring and a short scale kick. |
| Summary | The slide is framed like a trading card. The saved PNG keeps that frame. |

Palettes are per slide: a dark base, a field color, and one accent. They are listed in `THEMES` inside `template/js/story.js`.

`prefers-reduced-motion: reduce`, or `?motion=reduce`, skips wipes, waves, pulses, and confetti. The crossfade is 150 ms and counts jump to the final number. Autoplay still uses the beat clock. That is timing, not motion.

## Soundtrack

Web Audio only. No files and no samples. The chain is voices, a music bus, a compressor, then the speakers, with a `MediaStreamDestination` tap so a video export can carry the score.

| Voice | How it is made |
|---|---|
| Kick | Sine sweep, about 150 Hz down to 45 Hz |
| Clap | Band-passed noise around 1.8 kHz |
| Hats | High-passed noise, short, with a few open hats |
| Bass | Sawtooth into a lowpass, root notes of A minor, F, C, G |
| Chords | Detuned saws, either a pad or short stabs |
| Vocal lead | Saw and pulse through three formant filters that glide between vowel shapes |
| Arp | Triangle pluck on the busier slides |

Arrangements live in `ARR` in `template/js/story.js`. The title is mostly pad and a soft vowel. The middle slides add the full kit. The summary is the loudest.

A slide change plays a whoosh and a low impact, and the music bus ducks about 4 dB so the hit reads. The beat before an automatic advance is a riser. `M` or the meter button mutes. The meter is four bars driven by an analyser while sound is on.

`WrappedAudio.getBeat()` is the position in beats since the clock started. Visuals read it every frame. With sound off, a virtual clock at the same tempo keeps the cuts in time.

## Clips

**Save slide** and **Save summary** are 1080×1920 PNGs from `drawCard`. The chevron saves a GIF (540×960, the contour field drifting) or a video (720×1280) when `MediaRecorder` can encode one. If sound is already on, the video can include the soundtrack tap.

`?card=N` and `?card=summary` replace the page with the PNG, for a headless screenshot. `?slide=N&still=1` is the settled slide, with animation loops stopped.

`?static=1` skips motion and audio and lays every card out in a scrolling gallery. `scripts/export_cards.py` does the same headlessly and writes the PNGs. **Tune** stores presentation choices in `localStorage` and in an exported `theme.json`. The fields are listed in `docs/schema.md`.
