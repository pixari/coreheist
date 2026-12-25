## Why

Two signed-in players who finish a match learn who won, not how good they are. A rating gives each
match a stake, and matchmaking needs it to pair players of similar strength. The owner approved this
plan on 2026-12-24 and, on 2026-12-25, asked for it to be built.

Phase: 4 (platform). It serves no pillar and changes no rule of the game.

## What Changes

- **Every account has a rating**, an Elo number starting at 1000.
- **It moves with online matches between two different accounts**, also when a friend was invited by link, also in a
  rematch, also by forfeit. Matches against the bot or a guest never move it.
- **At most three rated matches per pair of players in 24 hours**; more can be played, unrated.
- **Players see it** on the account screen, in the lobby and the face-off (with "?" for the first 20
  matches), on the result ("+18") and in the history.
- **Both read before the start** whether the match is rated, and why not.

## Capabilities

### New Capabilities

- `rating`: which matches move the rating, by how much, and who sees it.

### Modified Capabilities

- `server`: a seat's rating is told next to its name.

## Non-goals

- Leaderboards, leagues, seasons, prizes. With few players a ranking says little and rewards cheating.
- A choice between rated and friendly matches: it can be added if players ask.
- Pairing players: the `matchmaking` change.

## Impact

- `packages/server`: a pure `rating.ts`, two columns on accounts, two on seats of past matches.
- `apps/client`: account, lobby, face-off, result, history.
- `packages/rules`: untouched, so no simulation of the game is needed.
