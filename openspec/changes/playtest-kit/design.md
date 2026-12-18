## Context

The client runs locally (`pnpm dev`) or as a private claude.ai page. Pages there can declare a `db`
capability: documents that the owner's Claude can read with its tools.

## Decisions

### A record that replays
`Session` already holds the seed and creates the bot from it. Recording the person's accepted intents
is enough to replay the whole match: create the session with the same config, apply each intent, and
let the bot play in between. A test checks that a replay reaches the same result.

### Where notes go
In order: the game server when `./api/health` answers `ok` (the Coolify deployment), the page
database when `claude.use("db")` resolves (the claude.ai page), otherwise `localStorage` under
`coreheist.notes`. The screen says which. Nothing is sent anywhere else.

### Deployment
The owner runs Coolify on their own server and domain. Coolify builds the root `Dockerfile` on every
push to `main`: stage one installs with pnpm and builds the client; stage two copies `dist/` and
`server/serve.ts` onto `node:22-alpine` and runs it as the `node` user. The server has no
dependencies: static files (long cache for hashed assets), `POST /api/notes` appends one JSON line to
`/data/notes.jsonl` (a persistent volume), `GET /api/notes` returns them with the `NOTES_TOKEN`, and
`/api/health` for Coolify's health check. CI builds the image so a broken Dockerfile never reaches
`main`.

Anyone with the URL can post a note: acceptable for a prototype whose address is not published.
Notes are capped at 512 KB each.

### First fixes
- `canAct` treats a unit with no move left as done unless an enemy (or, for a carrier, an ally) is
  next to it; a unit that cannot act is deselected; when no unit can act a banner says so and the End
  turn button pulses.
- `highlights` adds `reach`: visible enemies with an orthogonally adjacent tile among the move
  options. Clicking one sends a move to the cheapest such tile, then the attack.
- A carrier on the board turns the own base tiles gold and pulsing, with a banner; a stolen or
  dropped own core gets a banner too.
- A pending card shows a banner, a purple frame around the board, and a raised card.

### Build stamp
Vite injects the short commit and date at build time; the HUD shows them, and every record carries
them, so a note can be matched with the code that produced it.

## What each player sees

Nothing new about the match. The record holds the full config, including the bot's squad and deck,
but it is written only after the match has ended.

## Risks

- Records grow with the intents: about 200 per match, a few kilobytes. Well under document limits.
