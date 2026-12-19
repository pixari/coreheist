## Why

Owner's notes of 2026-12-18/19 and a remark on 2026-12-19:

1. "I placed a decoy but it doesn't show": it went between two enemies the owner could see and vanished
   at once, card spent. Worse, next to a hidden enemy it also vanished at once, which told the player
   an enemy was there.
2. "I jumped from one raised zone to another, it makes no sense": it was a normal walk (down, along,
   up: 3 steps), but pieces slid in a straight line, through walls, so it looked like a jump.
3. "First turn: I moved 2 units and the third was already done": the opening rule (the starting side
   moves 2 units), shown as "done".
4. "Don't ask for OK after the turn summary, just make it disappear."

Pillars: readable rules, fog is fair. Phase: 2 (playtest fixes).

## What Changes

- **Decoy**: refused next to an enemy the side sees (`enemy_adjacent`), and those tiles are not offered;
  next to a hidden enemy it is placed and vanishes only when an enemy moves next to it. Simulation:
  no measurable change (docs/simulation/2026-12-19-decoy-placement.md).
- **Moves are animated along their path**, tile by tile, with a small hop onto and off crates.
- **First turn**: the unit that cannot move yet says "next turn", and the hint says the third waits.
- **Turn summary** goes away by itself (folded into `turn-summary`).

## Capabilities

### New Capabilities

### Modified Capabilities

- `cards`: decoy placement.
- `client`: moves follow their path.

## Impact

`packages/rules` (engine, test), `packages/sim` (bot avoids the refused tiles), `apps/client`.
