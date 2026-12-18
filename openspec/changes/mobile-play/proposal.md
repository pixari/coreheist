## Why

The owner wants CoreHeist to be playable on a phone, now and always. Today the client needs a mouse
(right-drag to rotate, wheel to zoom, E to end the turn) and its panels overlap on a narrow screen, so
a match on a phone is not playable. Fixing it now is cheaper than after more screens exist.

Pillars: a game many people can play. Phase: 1 (the owner asked for it; no rule changes).

## What Changes

- **Touch controls**: a tap selects, moves, attacks and plays a target; one finger drags to rotate the
  camera, two fingers pinch to zoom and drag to pan. Mouse controls stay as they are.
- **Nothing cut off**: on a narrow screen the existing panels shrink and stop overlapping (the log
  folds, the hand scrolls sideways). This is a fit, not a mobile design: the real UI comes later and
  will be designed for phones from the start.
- **Fit the board**: the camera frames the whole board in portrait and landscape and refits on rotate.
- **Standing rule**: every client change keeps the game playable on a phone (working agreement and
  the smoke test run on a phone viewport too).

## Capabilities

### New Capabilities

### Modified Capabilities

- `client`: input works by touch as well as by mouse, and the layout fits a phone.

## Impact

`apps/client` only (HTML, CSS, input wiring, camera). No change to `@coreheist/rules` or the bot.
