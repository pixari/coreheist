## Context

Phase 0 used a Python simulator with a role bot that read the fogged state through helper functions.
Phase 1 has the real engine, whose only output for a player is `view(state, side)`.

## Decisions

### The bot is a player
A bot is an object with `next(view): Intent` and `rejected(error)`. The runner asks the bot for one
intent at a time, applies it, and gives the bot the new view. The bot never receives the state, so it
cannot cheat, and the same bot will sit in the client against the owner.

If the engine rejects an intent, the runner tells the bot, which drops its plan for that unit. A bot
that is rejected 20 times in one turn is forced to end the turn, and the runner counts it: the report
shows the rejection rate, which must stay near zero.

### Move options come from the view
`moveOptions(view, unitId)` runs the engine's own path search with the walls, the barricades and the
enemies that the view holds. It is the menu the client will show, so the bot and the human choose from
the same list. Hidden enemies can still stop a move: the engine decides, and the bot replans.

### One bot, two levels of play
`roleBot` reproduces Phase 0. `strongBot` adds four things on top of it, each switchable so their
effect can be measured: focus (attackers pick the enemy that the most allies can reach), escort
(non-carriers go for the known enemy closest to the carrier, or walk ahead of it), caution (the
carrier's path avoids tiles next to known enemies), and a defender that waits next to its pedestal. The report compares strong against role.

### Bot memory
The bot remembers only what a human could note down from its own views: roles, the id of the unit that
took its core, where enemies were last seen (from `view.lastKnown`), and which own units no known
enemy could see at the start of the turn (their attacks likely get the surprise bonus). Randomness in a bot comes from
its own seeded generator, so a run is reproducible from one seed.

### Metrics
Per run: matches, wins by capture and elimination, draws, starting side's win rate among decided
matches, each class's win rate among decided matches of squads that include it, median turns of
captures, rejected intents, milliseconds per match. Same definitions as Phase 0, so the numbers compare.

## What each player sees

Nothing new is shown. `moveLeft` and `moveOptions` derive from the side's own view: own units, the
visible enemies and barricades. A hidden enemy never shrinks the options, so the menu leaks nothing.

## Risks

- The engine clones the state on every intent and keeps every event. If a match is too slow for runs
  of thousands, the runner measures it first; any engine optimisation is a separate task in this change
  with the leak and determinism tests unchanged.
- The TypeScript bot will not match the Python bot move for move. The target is the same health
  metrics within a few points, not the same matches.
