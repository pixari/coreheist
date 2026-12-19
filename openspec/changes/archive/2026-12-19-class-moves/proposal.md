## Why

The owner wants the game deeper and more fun without making it complicated. Today the three classes
differ only in numbers, so every activation is "walk, then hit". One move per class, each explained in
one sentence and visible on the board, gives a real choice in most activations: who pushes, who
slips through, who calls the target.

Pillars: tactical choices, readable rules. Phase: 1 (the owner chose it from the parking lot ideas).

## What Changes

- **Runner, slip**: a Runner that does not carry the core may move through enemy units, paying one
  extra step for each; it can never stop on one.
- **Guardian, shove**: instead of attacking, a Guardian pushes an adjacent enemy one tile straight
  away from it. The tile must be free, not a wall and not high ground. A shoved carrier drops the core
  on the tile it was pushed from.
- **Scout, mark**: once per turn, for free, a Scout marks an enemy it sees. Until the end of the
  turn, every attack of its side on that enemy is a surprise attack (+1).
- **Opening**: the starting side activates two units in its first turn instead of one (with the new
  moves the second side won too often).
- The strong bot uses the three moves; the client offers them on the board and explains them.

## Capabilities

### New Capabilities

### Modified Capabilities

- `movement`: the Runner's slip.
- `combat`: shove and mark.
- `match-setup`: two units in the first turn.

## Impact

- `packages/rules` (engine, plan, types), `packages/sim` (bot), `apps/client` (input, text, rules
  panel), specs, a simulation report.
