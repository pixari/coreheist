## Why

The Phase 1 gate is the owner's verdict after ten matches against the bot. A verdict given from memory
in a chat loses most of what happened. Each match should leave a short note and a record that the
developer (or Claude) can read and replay.

Pillars: all four, measured on a person instead of a bot. Phase: 1, change 5 of 5.

## What Changes

- The prototype is deployed by the owner's Coolify from `main` on every merge, on the owner's domain:
  a Dockerfile builds the client and runs a dependency-free Node server that serves it and keeps
  notes. The build's commit shows on screen. (A private claude.ai page stays available too.)
- After each match the result screen asks for a note: "Play again?" (yes / not now), fun from 1 to 5,
  quick tags (boring, confusing, too slow, bot too strong, bot too weak, unfair, great moment), and an
  optional sentence. A "Note" button during the match takes a remark at any time.
- Each note is saved with a match record: build, map, squads, decks, seed, result, turns, and the
  person's intents, which replay the match exactly (the bot is deterministic).
- Notes go to the game server (`/api/notes`, readable with a token), or to the page's database on
  claude.ai, otherwise to the browser's local storage. `docs/playtest.md` explains how to read them
  and count matches towards the gate.
- First fixes from the owner's first match: the screen says when every unit has acted and the End
  turn button lights up; enemies reachable after a move are framed in red and a click moves next to
  them and attacks (never diagonally); a carrier gets a banner and its base tiles glow; card mode has
  a banner, a framed board and a raised card.

## Capabilities

### New Capabilities

- `playtest`: notes after and during a match, match records with replay, where they are stored.

### Modified Capabilities

None.

## Non-goals

- No analytics, no accounts, no notes from other people (Phase 2).
- No replay viewer in the client: a replay is a test or a script for now.
- Fixes beyond the owner's first four remarks: they come after, in small changes.

## Impact

`apps/client` (result screen, note form, record keeping, the four fixes, `server/serve.ts`),
`Dockerfile`, CI (image build), `docs/playtest.md`.
