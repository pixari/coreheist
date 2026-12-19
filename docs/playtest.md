# Playtesting the prototype

Phase 1 ends when the owner has played ten matches against the bot and decides whether they want to
play again (see [roadmap](roadmap.md)). This page says how matches are played and recorded.

## Play

- Deployed: the owner's domain, built by Coolify from `main` on every merge. The build (commit and
  date) shows under the squad panel.
- Also hosted as a private claude.ai page ("CoreHeist prototype"), republished by hand.
- Local: `pnpm install && pnpm dev`, then open http://localhost:5173.

## Deploy with Coolify (once)

1. New resource → Public or Private Repository (GitHub App) → `pixari/coreheist`, branch `main`.
2. Build pack: **Dockerfile** (the one at the repository root). Port: **3000**.
3. Storage: a persistent volume mounted at **/data** (the notes live in `/data/notes.jsonl`).
4. Environment: `NOTES_TOKEN` = a long random string (needed to read notes). Optionally tick
   "Build variable" for `SOURCE_COMMIT` so the build stamp shows the commit.
5. Domain: the one chosen for the prototype, with HTTPS.
6. Enable automatic deployment on push (webhook or GitHub App), so every merge to `main` deploys.
7. Health check path: `/api/health`.

## Notes

- After each match the result screen asks: play again?, fun from 1 to 5, quick tags, one sentence.
  "Skip note" is always there.
- The **Note** button in the top bar saves a remark at any moment of a match.
- Every note carries the match record: build, map, both squads and decks, seed, result, turns, and
  the person's intents. `Session.replay(config, intents)` plays the same match again, bot included.

## Where notes are kept

- On the deployed server: one JSON line per note in `/data/notes.jsonl`. Read them with
  `curl -H "Authorization: Bearer $NOTES_TOKEN" https://<domain>/api/notes` (or open
  `https://<domain>/api/notes?key=<token>` in a browser).
- After a gate, mark the notes as read: `curl -X POST -H "Authorization: Bearer $NOTES_TOKEN"
  https://<domain>/api/notes/archive`. They move to `/data/archive/` (never deleted), so
  `/api/notes` then shows only new notes. Read archived notes with `/api/notes?archived=1`.
- On the claude.ai page: in the page's database, collection `playtest`. Claude reads it with the
  artifact database tools (`db_list` on the page, collection `playtest`).
- Locally: in the browser's local storage, key `coreheist.notes`. Copy it from the browser's
  developer tools if it is needed.

## Counting towards the gate

A match counts when it ended (any result) and has a note of kind `match`. The gate summary lists, for
those matches: how many, the share with "play again", the average fun, the most common tags, and
the sentences.

## Playing a person by link (Phase 2)

On the setup screen, pick a squad and a deck and press **Play a friend (link)**. Copy or share the link; the
other person opens it, picks their squad and deck and presses **Join the match**. Each turn lasts 30 seconds;
when time runs out the turn ends as it stands. Reloading the page during a match puts you back in it.

The match server runs inside the same container and port as the site (WebSocket on the same host). To check
it without people: `pnpm --filter @coreheist/server emulate 100 wss://coreheist.com` plays 100 matches between
emulated players against the live server.
