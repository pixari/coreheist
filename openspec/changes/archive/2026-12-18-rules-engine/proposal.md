## Why

The rules v0.1 exist only as specs and as a throwaway Python simulator. Phase 1 needs them as one
TypeScript library that the simulator, the three.js client, and later the server all import, so that
no rule is ever written twice.

Pillars: all four (the engine enforces them). Phase: 1, change 2 of 5.

## What Changes

- `@coreheist/rules` implements rules v0.1: match setup, turns, movement, sight, combat, the core,
  the twelve cards, the end of the match, and maps as data.
- A pure API: `createMatch(config)`, `apply(state, side, intent)`, `view(state, side)`. State is plain
  JSON; randomness comes from a seeded generator stored in the state.
- The five Phase 0 maps that passed simulation ship as data, with the map checks (mirror, three routes).
- A few rules that the specs left open are made precise (see the delta specs).

## Capabilities

### New Capabilities

- `engine`: the API contract: intents in, results out, determinism, plain-JSON state, rejection of invalid intents.

### Modified Capabilities

- `vision`: decoys take the look of a class chosen by their owner; cores on the ground are public.
- `turn`: a unit's move may be split into several steps within its budget.

## Non-goals

- No simulator, no bot, no client, no server: later changes.
- No rule number changes. Numbers are those of rules v0.1.
- No performance work beyond what tests need.

## Impact

`packages/rules` only. No new runtime dependencies.
