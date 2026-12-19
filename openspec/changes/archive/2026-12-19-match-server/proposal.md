## Why

Phase 2 is two people playing by link. That needs a server that holds the match and decides every
intent, so neither browser can cheat or see through the fog. Step 2 of the Phase 2 plan.

Pillars: fair play under fog. Phase: 2.

## What Changes

- New package `@coreheist/server`: a Colyseus (0.18) match room for two seats. The room holds the
  state, applies intents with `@coreheist/rules`, and sends each seat only `view(state, side)` as a
  message (no shared state sync, so nothing hidden ever reaches a browser).
- Lobby: each seat sends its squad and deck; the match starts when both are valid.
- A dropped player has two minutes to reconnect to the same seat.
- Emulated players: strong bots that play through the real server as two clients, for tests and a
  load check (`pnpm --filter @coreheist/server emulate 100`).

Out of scope here: the browser client, the link and the 30-second turn timer (next change,
`match-by-link`), deployment (`invite-kit`).

## Capabilities

### New Capabilities

- `server`: authoritative match server.

### Modified Capabilities

## Impact

New package `packages/server` (dependencies `@colyseus/core`, `@colyseus/ws-transport`; dev
`@colyseus/sdk`). No rule change.
