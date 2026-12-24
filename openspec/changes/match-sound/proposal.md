## Why

The owner, 2026-12-24: "aggiungi anche effetti sonori e colonna sonora opzionali", as part of making
CoreHeist feel like a real game. Today the game is silent: a hit, a core taken or the opponent's turn
starting pass without a sound, and on a phone the eye is often on one corner of the board.

Pillar: a real game, on a phone. Phase: 3 (depth), the audio half of the presentation pass.

## What Changes

- Sound effects for what the player does (tap, select, preview, refused order) and for what happens in
  the match (steps, hits, downs, shoves, cards, scans, mines, cores taken and back, turns, the end).
- A soundtrack that follows the match: calm at the start, more drive once enemies are seen or the
  turns run on, and a pulse while a core is off its pedestal.
- The last five seconds of an online turn tick.
- Two switches, Effects and Music, in the match settings and the match menu, remembered on the device.
  Both start on; nothing plays before the person's first tap or key, as browsers require.

## Capabilities

### New Capabilities

### Modified Capabilities

- `client`: sound effects and soundtrack, each optional.

## Non-goals

- No recorded audio files: every sound is made in the browser with Web Audio, so nothing is downloaded
  and the style can change in code.
- No volume slider yet; the phone's own volume and the two switches are enough for a beta.
- No sound for what the player cannot see: cues come only from `view(state, side)`'s events.

## Impact

`apps/client`: `platform/audio.ts` (the engine), `match/sounds.ts` (events to cues, soundtrack tension),
a `SoundToggles` component, the shell's sound setting, `app/main.ts` wiring. No rule or server changes.
