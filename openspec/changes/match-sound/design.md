## Context

The client is Preact screens over a three.js board (docs/architecture/client.md). Match events reach the
client through `view(state, side).events`, the same list the board animates and the log reads.

## Decisions

- **Synthesised, not recorded.** Oscillators, filtered noise and a small convolution room give tight,
  consistent cues with no files to load on a phone. Recipes live in one table in `platform/audio.ts`.
- **Two layers.** `platform/audio.ts` knows sound only (no game imports); `match/sounds.ts` maps game
  events to cues and is pure, so it is unit tested. `app/main.ts` feeds the view's new events to it.
- **Timing.** A move's steps are spaced like the board's move animation (132 ms a tile), and the sounds
  after a move wait for its last step.
- **Soundtrack.** A short D-minor loop at 96 BPM scheduled ahead with the Web Audio clock. Its tension is
  `intensityOf(view)`: 0 at the start or after the end, 1 from turn 4 or once enemies are seen, 2 while
  any core is off its pedestal. Changes take effect on the next sixteenth.
- **Level.** A bus compressor, make-up gain and a limiter put the mix near −21 LUFS with no clipping.
- **Browsers.** The audio context starts on the first tap or key, suspends while the page is hidden, and
  stays off when Web Audio is missing.

## Risks

- iPhone's silent switch mutes Web Audio: on a real iPhone, the owner checks what the switch does.
- Long matches: each cue makes a few short-lived nodes; they stop themselves.
