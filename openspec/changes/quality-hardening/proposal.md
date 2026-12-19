## Why

The owner, 2026-12-19, after Phase 3: "what matters is the quality of the product, the code,
security, solidity, playability". A review of the server found that anyone could fill its disk
(unlimited public writes), make it replay huge made-up matches, open rooms without limit, or flood a
match with messages; the running server did not know its own commit; errors vanished unlogged; and
`main.ts` had grown to 600 lines. No new feature until these are fixed.

## What Changes

- Public writes (`POST /api/notes`, `POST /api/matches`): a limit per address (429), a body limit of
  128 KB (413), and a data budget on disk (`MAX_DATA_MB`, 1 GB by default; past it, 507). Behind
  Coolify's proxy the address is the last `x-forwarded-for` entry (`BEHIND_PROXY=1` in the image).
- Recordings from the browser are replayed only if they name a real map (catalog or `gen-<n>`, never
  rows sent along) and have at most 3000 moves.
- Map names are checked as own keys of the catalog (`toString` is not a map).
- Matches: matchmaking limited per address (429), at most 500 open rooms, and a client that sends
  more than 30 messages a second is dropped (it counts as disconnected). Emulated players pace
  themselves at one intent every 40 ms.
- The token is compared in constant time; the `Authorization` header is preferred over `?key=`.
- Every response carries a strict content security policy and `nosniff`, `no-referrer`, `DENY`.
  The online end-to-end test fails on any policy violation.
- Errors are logged; a malformed path answers 400; a failure after headers closes the connection.
- Dockerfile: `SOURCE_COMMIT` reaches the running server (build arguments end with their stage).
- `main.ts` split: the HUD (`hud.ts`), panels (`panels.ts`) and DOM helpers (`dom.ts`).
- Played changes archived: `match-server`, `match-by-link`.

Data on `/data` (persistent volume, backups) is the owner's, in Coolify.

## Capabilities

### New Capabilities

### Modified Capabilities

- `server`: limits on public writes, matchmaking and messages; security headers.

## Impact

`apps/client/server/serve.ts`, `packages/server` (limits, room, server, emulated), `packages/rules`
(`isCatalogMap`), `apps/client/src` (split), `Dockerfile`, tests. No rule changes: no simulation needed.
