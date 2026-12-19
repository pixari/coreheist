## Why

The owner asked for "a box that says, briefly, what happens each turn". Today the bot's turn shows only
as moving pieces and log lines, which are easy to miss, and on a phone the log is folded. As soon as the
opponent is a person (Phase 2) the player must know what the other side did. First change of Phase 2.

Pillars: readable rules. Phase: 2.

## What Changes

- When the person's turn starts, a box sums up the opponent's last turn in a few lines: what hit the
  person's units, what happened to the cores, which cards were played, how many enemies were seen
  moving. Only from `view(state, side)`: nothing unseen is mentioned.
- The box goes away by itself after a few seconds, or on a tap or the first action (owner, 2026-12-19: "don't ask for OK, just make it disappear"), and does not come back for that turn.

## Capabilities

### New Capabilities

### Modified Capabilities

- `client`: the turn summary.

## Impact

`apps/client` only. No rule change.
