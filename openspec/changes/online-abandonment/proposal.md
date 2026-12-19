## Why

The owner, 2026-12-19: online players who leave must not stall a match forever, but a short drop must
not cost a turn either ("it is not fair if someone is away 30 seconds and loses a turn"). The rule:
when you are disconnected the match waits for you, a disconnect timer runs, and when it runs out you
are out. Default agreed: 2 minutes per player per match, in total, so repeated drops cannot stall.

Also from the owner: the turn summary seemed missing online. It shows, but its auto-hide countdown ran
even in a background tab, so it could vanish unseen.

Phase: 3, online fixes.

## What Changes

- `concede` intent in the rules: either side, at any moment; the opponent wins by forfeit. Recorded
  like any intent, so a forfeit replays.
- Match room: a player who drops mid-match stops its turn clock (resumed with the time it had), and
  its disconnect budget (2 minutes in total) runs; at zero it concedes. Leaving a running match on
  purpose concedes at once. The opponent sees the countdown.
- Client: "your opponent is disconnected: 1:45 to come back, or you win", "paused" clock, forfeit
  result text, the rule in the lobby.
- Turn summary: the auto-hide countdown starts only while the page is visible.

## Capabilities

### New Capabilities

### Modified Capabilities

- `server`: disconnect time.

## Impact

`packages/rules` (types, engine), `packages/server` (room, host, server, emulated), `apps/client`.
