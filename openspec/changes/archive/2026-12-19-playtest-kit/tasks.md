## 1. Records

- [x] 1.1 Session records accepted intents; `replay(record)`; test that a replay reaches the same result
- [x] 1.2 Build stamp (commit, date) in the HUD and in records

## 2. Notes

- [x] 2.1 `notes.ts`: page database when available, local storage otherwise
- [x] 2.2 Note form on the result screen; "Note" button during a match
- [x] 2.3 `docs/playtest.md`: how to play, read notes, count matches for the gate

## 3. Fixes from the first match

- [x] 3.1 Units done and End turn; attack reach and attack after a move; carrier and stolen core banners, glowing base; card mode

- [x] 3.2 From the owner's notes (2026-12-18): the "all units acted" banner ends the turn on click; the card-mode banner hides after the card resolves (its class collided with the hand cards' `.card` style); Aim is refused on a unit that has already attacked; a clear message when a unit has no attack left; the squad panel says how returns work
- [x] 3.3 Notes archive on the server (`POST /api/notes/archive`, `?archived=1`), never deleting

## 4. Hosting

- [x] 4.1 `server/serve.ts` (static files, notes, health) with tests; Dockerfile; CI builds the image
- [x] 4.2 Owner sets up Coolify (steps in `docs/playtest.md`); hosted claude.ai page republished
- [x] 4.3 `pnpm check`, browser smoke test, `openspec validate --all --strict` green 

## 5. Close

- [x] 5.1 Owner tries it: play a match on the deployed prototype and leave a note; read it back together  (owner played and passed the Phase 1 gate on 2026-12-19)
