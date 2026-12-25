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
3. Storage: a persistent volume mounted at **/data** (notes in `/data/notes.jsonl`, match recordings
   in `/data/matches/`, player accounts in `/data/accounts/`). Without it, a redeploy loses them all.
   Back this volume up outside the server too: the copies described below live on the same volume.
4. Environment: `NOTES_TOKEN` = a long random string (needed to read notes). In the application's
   settings, turn on "Include Source Commit in Build" so `SOURCE_COMMIT` reaches the build and the
   running server (the build stamp and recordings then show the commit, not "unknown").
   Optional: `MAX_DATA_MB` (default 1024): past it the server refuses new notes and recordings.
5. Limits (built in): notes and recordings, 30 per address at once then one every 10 seconds, 128 KB
   each; matchmaking 20 per address then one every 3 seconds; 500 open matches; a client sending
   more than 30 messages a second is dropped.
6. Domain: the one chosen for the prototype, with HTTPS.
7. Enable automatic deployment on push (webhook or GitHub App), so every merge to `main` deploys.
8. Health check path: `/api/health`.

## Notes

- After each match the result screen asks for fun from 1 to 5, quick tags and one sentence, all
  optional. The note is saved when the person leaves the screen; **Rematch** (or **New match**)
  records "play again: yes", **Menu** records "no".
- **Menu > Leave a note** saves a remark at any moment of a match.
- **Home > Give feedback** sends feedback without a match (kind `feedback`): a mood from 1 to 5,
  `about` (bug, idea, confusing, praise), a message, the build and the person's screen and browser. It
  asks for no contact data. It counts as sent only when the server took it.
- Every note from a match carries the match record: build, map, both squads and decks, seed, result, turns, and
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

## Match recordings

Every match is recorded, without the player seeing anything (owner's decision, 2026-12-19): the
setup (seed, map, modifier, squads, decks) and every accepted intent of both sides, in order. The
rules are deterministic, so that is enough to rebuild the whole match (`replayRecording` in
`@coreheist/rules`) for a future replay viewer and for statistics. About 1 KB per match, gzipped.

- Online matches: the match server records them when they end, or when the room closes unfinished.
- Matches against the bot: the browser sends them (`POST /api/matches`) at the end, or when the person
  leaves the match. The server replays each one and marks it `verified`.
- Stored in `/data/matches/<day>.ndjson.gz`: one JSON line per match (`id`, `mode`, `build`,
  `startedAt`, `endedAt`, `recording`, and `verified` for bot matches).
- Read them with the notes token: `https://<domain>/api/matches?key=<token>` lists the days,
  `...&day=2026-12-19` downloads one day (read with `zcat`).
- A recording replays with the rules of its `build` (the commit): check that commit out to replay an
  old one.

## Player accounts

`/data/accounts/accounts.db` (SQLite) holds the accounts: ID, password hash, name, date, hashes of the
open sessions, and the finished matches of signed-in players (result, map, squads, names). No email, no address. `/data/accounts/backups/` holds a copy per day, the last seven, and one from
before each change of the database's structure (`before-v<n>.db`, kept a week).

To restore a copy: stop the application, delete `accounts.db`, `accounts.db-wal` and `accounts.db-shm`, copy
the backup to `accounts.db` (owned by the user `node`), start it again. Accounts and passwords go back to that
day.

If the file cannot be opened the site still works for guests, the account routes answer 503 and the log says
why. Limits: 5 new accounts per address, then one every 10 minutes; 10 sign-ins per address, then one every 30
seconds; 10 wrong passwords per ID, then one every 5 minutes. A restart resets them.

## Statistics

- `https://<domain>/stats` shows matches started and finished per day (bot and online), new accounts per day, and how
  many accounts finished one match, or two. It asks for the notes token once per browser. Days are UTC.
- The same numbers as JSON: `curl -H "Authorization: Bearer $NOTES_TOKEN" https://<domain>/api/stats`.
- Tests and the owner's own matches are included. A deleted account leaves the counts.
- Guests have no identifier. For an estimate of the visitors who play, look in Umami at the events `match-started`
  and `match-finished` (their `mode` is `bot` or `online`), sent only from coreheist.com.

## Counting towards the gate

A match counts when it ended (any result) and has a note of kind `match`. The gate summary lists, for
those matches: how many, the share with "play again", the average fun, the most common tags, and
the sentences.

## Finding an opponent

On the home screen, pick **Find opponent** and press **Play**. The server pairs people who are searching at the
same time: ratings close to each other first, anyone after 30 seconds. The found match must start within 15
seconds, or the search starts again. To try it alone, use two devices, or two browsers with different accounts.

## Playing a person by link (Phase 2)

On the home screen, pick **Vs friend** and press **Play**. Copy or share the link; the other person opens
it, checks their squad and deck and presses **Join**. Each turn lasts 30 seconds;
when time runs out the turn ends as it stands. Reloading the page during a match puts you back in it.

The match server runs inside the same container and port as the site (WebSocket on the same host). To check
it without people: `pnpm --filter @coreheist/server emulate 100 wss://coreheist.com` plays 100 matches between
emulated players against the live server.
