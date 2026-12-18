## Why

Phase 1 needs numbers from the real rules, not from the Python sketch of Phase 0. The gate asks for the
health metrics in range on `@coreheist/rules`, and the prototype needs an opponent for the owner to play
against. Both come from one bot that plays only from what its side can see.

Pillars: 2 (fog of war: the bot plays from its view, never from the state) and 1 (steal the core: the
metrics measure how matches are won). Phase: 1, change 3 of 5.

## What Changes

- `@coreheist/rules` gains one shared helper, `moveOptions(view, unit)`: where an own unit can go right
  now, as the side knows it. Views gain `moveLeft` per own unit. The engine's path search moves to its
  own module so the engine and every player use the same search.
- New package `@coreheist/sim`:
  - a role bot (attack, defend, hunt the carrier, recover the core) ported from Phase 0, reading only
    `view(state, side)` and sending only intents;
  - a stronger bot: attacks coordinated on one target, an escort for the carrier, a carrier that avoids
    known enemies;
  - a match runner, the health metrics, and a command line (`pnpm sim`).
- A simulation report on maps `alpha` and `bravo`, compared with Phase 0.
- `tools/sim-v0` is deleted once the numbers are reproduced.

## Capabilities

### New Capabilities

- `simulation`: bots that play from the view, the match runner, the health metrics, and the report.

### Modified Capabilities

- `engine`: adds move options computed from the view.

## Non-goals

- No rule number changes. If the metrics are out of range, the report says so and a later change
  proposes the fix.
- No client, no server, no bot difficulty levels for players.
- No machine learning, no search over future turns.

## Impact

`packages/rules` (one helper, one view field), new `packages/sim`, CI unchanged apart from the new
package's tests. No new runtime dependencies.
