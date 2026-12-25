## Decisions

### 1. Counted from what is already kept

Matches are counted from the recordings, one file per day; accounts from `accounts.db`. Nothing new is stored, and the
numbers go back to the first recorded match. A day's count is kept in memory with the file's size and is made again only when
the file has grown.

Days are UTC, like the recording files, and a match belongs to the day it ended. "Finished" means it has a
result, giving up included. A match against the bot is recorded from its first move, an online one from its start.

A deleted account leaves the counts, because nothing of it is kept.

### 2. The page is drawn by the server

It is one table, for one person. A page in the client would ship to every player and need stories and
snapshots. The server's page has no script; its content security policy allows only its own style, by hash.

### 3. The token opens it once per browser

`/stats` asks for the notes token in a form and answers with an HttpOnly cookie limited to `/stats`, so the token does not
stay in the address or the history. The cookie holds an HMAC made with the token, not the token; changing the
token ends it. Wrong tokens are limited to 10 per address, then one every 30 seconds.

### 4. Events say only the mode

`match-started` is sent at the person's first move, `match-finished` at the result, once per match. A
match resumed after a reload is not started again. Umami's script already ignores every domain but coreheist.com, and
if it is blocked or missing nothing happens.

## What each player sees

Nothing new in a match. The events carry the mode only, nothing from the match state or `view(state, side)`.
