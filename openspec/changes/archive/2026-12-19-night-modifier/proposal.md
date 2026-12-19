## Why

Phase 3, second step: the first map modifier. The owner picked Night on 2026-12-19, out of Night,
Storm and Blackout. It builds on the fog that is already there and gives a reason to pick fights
carefully instead of trading blows head-on: whoever attacks shows where they are.

Pillars: tactical depth, simple rules. Phase: 3 (depth).

## What Changes

- **Night** modifier in `packages/rules`: sight −1 for every unit (at least 1); an attacker is seen by
  the enemy until the start of its own next turn (`exposedUntil` on the unit, `exposed` in the view).
- **Simulation** before and after on alpha, bravo and the 42 pool maps:
  docs/simulation/2026-12-19-night.md.
- **Client**: day/night choice in setup (a random setup picks night one time in four), darker blue
  light at night, a bright ring on any unit that gave itself away, "seen by the enemy" in the squad
  panel, "night" in the top bar and in the lobby.
- **Match server**: the host's choice travels with the link (`modifier` in the create options and in
  `seat`).

## Capabilities

### New Capabilities

### Modified Capabilities

- `maps`: the Modifiers requirement gains Night.

## Impact

`packages/rules` (types, engine, sight, view, tests), `packages/server` (host, room), `apps/client`.
