## Why

Step 3 of Phase 2: two people play a match by sharing a link, through the match server. The owner
decided the anti-stall rule on 2026-12-19: 30 seconds per turn in total, then the turn ends.

Pillars: a game many people can play. Phase: 2.

## What Changes

- **Server**: a 30-second clock per turn. When it runs out the turn ends as it stands (cards over the
  hand limit are discarded from the end of the hand first). Each seat is told when a turn starts and
  how long it has. The match server runs inside the production server, on the same port as the site.
- **Client**: "Play a friend (link)" on the setup screen creates a match and shows a link to copy or
  share; opening the link shows "Join the match". The board, the hand and the turn summary work as
  against the bot; the top bar shows the seconds left. A reload during a match reconnects to the same
  seat. Texts say "your opponent" instead of "the bot".
- **Tests**: a browser test with two pages (one a phone) plays through the production server: link,
  join, turn handover, the clock ending a turn.

## Capabilities

### New Capabilities

### Modified Capabilities

- `server`: the turn clock.
- `client`: playing a person by link.

## Impact

`packages/server` (clock, `attachMatches`), `apps/client` (online session, lobby, clock), Dockerfile
(the image now runs the whole workspace). No rule change.
