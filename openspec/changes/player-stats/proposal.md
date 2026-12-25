## Why

The owner, 2026-12-25: do we have statistics on people who played, how many matches they played and whether they
registered? The data is on the server (recordings, accounts) but nothing sums it up, the number of accounts cannot
be read at all, and Umami counts page visits, not play. The owner approved both parts below the same day, to have
them before inviting players.

Pillar: always playable, by anyone (we cannot tell without counting). Phase: 4 (platform); it also covers the counters
the postponed `invite-kit` asked for (matches started, finished, players who play a second match).

It opens while earlier changes only wait for the owner to try them; it touches none of their behaviour.

## What Changes

- `/stats`, a page for the owner behind the notes token: per day, matches begun and finished (bot and online) and new
  accounts; in total, accounts, and accounts with at least one and at least two finished matches.
- `GET /api/stats`: the same numbers as JSON, with the token.
- Two Umami events, `match-started` and `match-finished`, each with `mode` (bot or online), so that Umami can
  estimate how many visitors play, guests included.
- "About the beta" says that started and finished matches are counted too.

## Capabilities

### New Capabilities

### Modified Capabilities

- `server`: the statistics page and its JSON.
- `client`: the two events and the line on the about page.

## Non-goals

- No identifier for guests: the server keeps not knowing whether two guest matches were one person's.
- No names, IDs or per-player rows on the page. No public numbers, no charts, no leaderboard.
- No copy of Umami's visits on the page.

## Impact

`packages/server` (counting), `apps/client/server` (page, route), `apps/client/src` (events, about page),
docs/playtest.md. No new dependency, no database migration, no rule change.
