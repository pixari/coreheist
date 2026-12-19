## Why

Phase 3 (depth) starts with the owner's pick of 2026-12-19: "generated maps and modifiers". Two hand-made
maps get learned fast; a new map each match keeps the route choice fresh, which is where the tactical
depth of CoreHeist lives.

Pillars: every match reads differently, fairness is measured. Phase: 3 (depth), first step.

## What Changes

- **Map generator** in `packages/rules` (pure, seeded): `gen-<seed>` names a 17 × 11 mirrored map with
  bases and pedestals in the usual places, wall pieces, slow patches, a terminal and crates on a flank.
  A map is accepted only if every free tile is reachable and there are three disjoint routes to each
  pedestal. The name is enough to rebuild the same map on the client, server and simulator.
- **Map pool**: only seeds that pass the simulation enter play (`MAP_POOL`). Report:
  docs/simulation/2026-12-19-generated-maps.md.
- **Setup**: "new map" button; a random setup picks a pool map half the time. The match server accepts
  generated names and picks from the hand-made maps plus the pool.
- Modifiers come next, one at a time, each in its own change with its own simulation.

## Capabilities

### New Capabilities

### Modified Capabilities

- `maps`: generated maps and the map pool.

## Impact

`packages/rules` (mapgen, engine, maps, tests), `packages/server` (host, room), `apps/client` (setup, lobby).
