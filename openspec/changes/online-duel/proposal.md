## Why

The owner, 2026-12-24: "transform it into a AAA+ 2-players online web game". Today a match between two
people works but feels like a test harness: the opponent is "Your opponent", the lobby is a link and a
spinner, the match starts without ceremony, and when it ends the only way to play again is to make a new
link and send it again.

Pillar: a real two-player online game, on a phone. Phase: 3 (depth), the online half of the presentation
pass. Accounts, Elo and matchmaking are out: they have their own approved plan.

## What Changes

In rounds, each one shippable on its own:

1. **Who you play.** Every player has a call sign ("Silent Fox 27") drawn from fixed word lists, never
   typed, re-drawable in the match settings and remembered on the device. The lobby shows both players
   face to face with whether each squad is in; the log, clock and result name the opponent by it.
2. **The start and the turns.** A face-off at the start of every match (both names, the map, who moves
   first) that goes by itself or on a tap, then a "Your turn" sweep whenever the person's turn starts.
3. **Rematch.** At the end of an online match both players can ask for a rematch in the same room: when
   both have asked, a new match starts on the same map with sides swapped, without a new link.
4. **Quick signals.** A handful of fixed phrases ("Good luck", "Nice move", "Oops", "Well played") the
   players can send each other during a match, shown briefly by the opponent's name; rate limited by the
   server and mutable. No free text.
5. **Connection.** The opponent's presence in the top bar, a clear banner while they are away with the
   time they have left, and a visible "reconnecting" state for the person's own connection.

## Capabilities

### Modified Capabilities

- `client`: call signs, the face-off, turn banner, rematch, quick signals, connection state.
- `server`: call signs and signals relayed between seats, rematch in the same room.

## Non-goals

- No accounts, ratings, friends lists or matchmaking (see the `accounts` change).
- No free-text chat or typed names: nothing a stranger writes reaches another player.
- No spectators.

## Impact

`packages/rules` (call sign lists, pure), `packages/server` (room messages), `apps/client` (lobby,
match screen, result, settings, main wiring). No rule changes.
