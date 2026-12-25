## Why

Playing a person needs a friend and a link. A player who arrives alone can only meet the bot. The owner
asked on 2026-12-25 for matchmaking to be built now, after accounts and rating.

Phase: 4 (platform). It serves no pillar and changes no rule of the game.

## What Changes

- **A third way to play: "Find opponent".** The game pairs two people who are searching, close ratings
  first, wider as they wait. No account is needed; guests are treated as rated 1000.
- **Nobody waits in the dark.** The screen says how many people are searching and always offers the bot.
- **If the opponent does not show up**, the search goes on by itself.

## Capabilities

### New Capabilities

- `matchmaking`: searching, pairing, and what happens when nobody is found or somebody leaves.

### Modified Capabilities

- `client`: the home screen offers to find an opponent.

## Non-goals

- Leaderboards, tournaments, choosing the map or refusing an opponent.
- Searching while playing the bot, and notifications when an opponent appears.
- More than one server process.

## Impact

- `packages/server`: a pure pairing function, a `queue` room; the match room closes a found match that does not start.
- `apps/client`: home, the waiting screen, `match/`.
- `packages/rules`: untouched, so no simulation of the game is needed.
