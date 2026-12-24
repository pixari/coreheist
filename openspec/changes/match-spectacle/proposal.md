## Why

The owner, 2026-12-24: "Make it look awesome. Make it look like a real game", then "go crazy,
exaggerate", with the phone version perfect, in at least ten rounds of visible improvement. Today the
board is nearly black under the fog, the pieces are capsules that slide, and a hit, a takedown or a
stolen core looks like any other move.

Pillars: steal the core (the big moment must feel big) and fog of war (the unseen part must be
readable as unseen, not invisible). Phase: 3 (depth), visual pass asked for by the owner.

## What Changes

- The vault: detailed walls, floor, crates, consoles and pedestals; lamp light with real shadows,
  computed once per map; a hall with a vault door behind each base.
- Fog of war: unseen tiles stay readable as a cold, dark plan of the map with a clear border.
- Operatives: articulated figures with a silhouette per class, that idle, run, vault onto crates,
  strike, stagger, fall and carry the core.
- Effects: hits, takedowns, cards, mines, returns; the core's theft raises an alarm in the vault.
- Camera: a short entrance, impact on hits, a push on the moments that decide a match. All of it is
  off for people who ask their device for reduced motion.
- Frame rate: the board is drawn with few calls and lowers its own resolution when a device is slow.

## Capabilities

### New Capabilities

### Modified Capabilities

- `client`: how the board looks, moves and reacts.

## Non-goals

- No rule, number, map or card changes. No new information on the board: everything is drawn from the
  view, as before.
- No interface (HUD) or sound changes: those are in other changes.
- No downloaded models or textures: everything is built in code.

## Impact

`apps/client/src/board` only. `BoardScene` keeps its public methods.
