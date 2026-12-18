## Why

After their first matches the owner said the game lacks tactical depth and adrenaline: "I know the
opponent will come at me head-on, all together, and I must do the same. There was not much to do."
The simulator agrees: one objective and a short road through the middle make the straight push the
best plan, which is why so many matches end in eliminations. The bot is not the problem; the rules
give no reason to split up or to take a detour.

Pillars: tactical choices under fog, tension. Phase: 1, before the gate verdict (the owner asked for it).

## What Changes

- **High ground** (`^` on maps): a walkable tile that costs as much as slow ground to enter.
  - A unit on high ground sees 2 tiles farther and sees over walls (smoke and barricades still block).
  - A unit on high ground is seen by any enemy within that enemy's sight range, walls notwithstanding.
- **Leap**: a unit that starts its activation on high ground and has not moved may, instead of moving,
  jump to a free tile that is not high ground, at most 2 steps away, over anything in between. Its
  movement for the activation is then spent, and its attack this activation counts as a surprise.
  It is an ambush: you see from above, then come down on someone.
- **Terminals** (`T` on maps): a walkable tile. At the end of its side's turn, each unit standing on a
  terminal draws one card for its side.
- Map variants for the simulation: alpha and bravo with high ground only, terminals only, and both,
  placed on the flanks. The variant that best meets the goals below replaces the current layouts.
- The strong bot learns to climb, leap and use terminals, so the simulator can measure the rules.
- The prototype shows high ground raised in 3D and terminals as marked tiles, and offers the leap.

## Goals (measured by the simulator, strong bot on both sides)

- Units spread out: the share of turns in which a side has a unit at least 5 tiles from its
  nearest ally rises clearly against today's maps.
- Fewer eliminations: eliminations fall below 35% on both maps, with draws still under 20%.
- The existing health targets still hold (starting side 45–55%, each class 44–56%).

## Capabilities

### New Capabilities

### Modified Capabilities

- `movement`: the leap; entering high ground.
- `vision`: sight from and onto high ground.
- `turn`: terminals at the end of a turn.
- `maps`: two new tile kinds.

## Impact

- `packages/rules` (board, movement, sight, engine, types, maps), `packages/sim` (bot, metrics),
  `apps/client` (render, input, text), specs, a simulation report.
- Recorded matches on the old layouts no longer replay once the layouts change.
