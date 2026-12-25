## Why

The owner's note of 2026-12-24 (map gen-40, turn 8, fun 3/5):

1. "I did not understand when I lost the stolen core." Replaying the match: the Runner took the core,
   Swap carried it along, and on the bot's turn its Guardian shoved the Runner, which dropped the
   core. The summary said "The enemy core was dropped" on one line and "Enemy Guardian shoved your
   Runner back" on another, with nothing saying where the core was now. The next turn the Runner ran
   home without it.
2. "Shove is nice but the button does not show." Shove only appeared as a dim button after
   selecting a Guardian, never at the moment of aiming at the enemy.
3. "When I play a card I don't want the view to change at once." Picking a card made the hand row
   taller, the board was framed again and the camera went back to its starting view, losing the
   person's turn and zoom.

Pillars: readable rules. Phase: playtest fixes, no new rules.

## What Changes

- **A dropped core is told with its cause**, in the summary and the log: "Enemy Guardian shoved your
  Runner back: it dropped the enemy core." (also for Hook and a downed carrier). While the enemy core
  lies on the ground the summary and the coach line say so and how to pick it up again.
- **Shove is offered where it is needed**: a Guardian aiming at an adjacent enemy it can shove gets
  Attack, Shove and Cancel, and the coach line names the choice. Class moves and Pass core use the
  side's colour instead of the dim style.
- **The camera stays where the person put it**: a picked card rises without growing the row, and
  when the bars do change size the board is framed again on top of the person's turn, tilt, zoom
  and pan.

## Capabilities

### New Capabilities

### Modified Capabilities

- `client`: camera kept when the bars change, dropped core told, shove offered on the attack preview.

## Impact

`apps/client` only (match text and coach, match screen, action bar, card face, board scene). No rule
or number changes, so no simulation.
