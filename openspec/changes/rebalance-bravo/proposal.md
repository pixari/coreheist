## Why

With the stronger bot on both sides, the starting side wins only 41.8% of decided matches on bravo
(target 45–55%), and 44.9% of matches end by elimination. Bravo passed its Phase 0 gate with the weaker
Python bot, so the map no longer meets the "Simulation before play" requirement. The owner asked to go
ahead with the two off-target numbers from the simulator report while they set up the playtest.

Pillar: fair tactical duel (neither side should win by going second). Phase: 1, follow-up to `simulator`.

## What Changes

- Bravo gets two wall tiles in the middle column, one row above and one below the centre: (8,4) and
  its mirror (8,6), both slow ground before. The map stays mirrored and keeps four disjoint routes from
  each base to the enemy pedestal.
- The map requirement now says the simulation gate is measured with the strongest bot, and that a map
  that fails after the bot improves is changed and simulated again.
- A simulation report before and after: `docs/simulation/2026-12-18-bravo-centre.md`.
- No rule number changes. Alpha is untouched.

## Capabilities

### New Capabilities

### Modified Capabilities

- `maps`: the simulation gate names the bot it is measured with.

## Impact

- `packages/rules/src/maps.ts` (bravo layout), `docs/simulation/`, `openspec/specs/maps`.
- Recorded bravo matches from before this change no longer replay on the new layout.
