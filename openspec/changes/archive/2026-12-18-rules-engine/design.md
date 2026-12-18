## Context

Rules v0.1 are specified in `openspec/specs`. The engine is the only place they are implemented.
Consumers: the simulator (change 3), the client against the bot (change 4), the server (Phase 2).

## Goals / Non-Goals

**Goals:** a pure, deterministic, fully tested rules library; a view per side that leaks nothing.

**Non-Goals:** speed, bots, rendering, networking.

## Decisions

- **Immutable API over plain JSON.** `apply` returns a new state (structured clone) and never mutates its
  input. State is JSON-serialisable so it can be stored, sent, and replayed. Speed is not a goal yet.
- **Intents, not results.** Intents: `move`, `attack`, `passCore`, `playCard`, `discard`, `endTurn`.
  `apply` returns `{ ok: true, state, events }` or `{ ok: false, error }` with a stable error code.
- **Seeded randomness.** A small PRNG (sfc32) whose four-word state lives in the match state. It decides
  the first player, the deck orders, and entity ids. Same seed, same intents, same match.
- **Opaque ids.** Units and decoys get ids drawn from the PRNG, so a decoy's id cannot give it away.
- **Exact line of sight.** A tile blocks sight when the segment between the two centres passes through
  the tile's interior (Liang–Barsky clipping on the tile square, positive length). Touching a corner does
  not block.
- **Integer costs.** Terrain costs are stored in half steps (open 2, slow 4, lane 1) to keep 0.5 exact.
- **Paths are planned from the mover's knowledge.** The path avoids walls, barricades, and enemies the
  side can see. An unseen enemy on the way stops the unit on the tile before it and is revealed.
- **Split moves.** A unit may move in several steps until its budget is spent or it acts.
- **Events with an audience.** Each event is addressed to both sides or to one; `view` returns only the
  side's events. A played card is announced to the opponent; its target only if the opponent sees it.
- **No rejection leaks.** An intent is never rejected because of something the side cannot see. Barricade or Decoy on a tile
  holding a hidden enemy is spent with no effect (the owner is told); Throw passes over enemies the thrower cannot see.
- **Effects carry an expiry** keyed on the owner's turn number ("until your next turn" = expires at the
  start of the owner's next turn).

What each side sees: everything a seat receives comes from `view(state, side)`: own units, own hand,
deck sizes, enemy entities on tiles the side sees (decoys included, indistinguishable), last known
positions, cores on pedestals or on the ground, the turn, the result, and the side's events.

## Risks / Trade-offs

- Structured cloning per intent is slow for large simulations → measure in change 3; switch to a
  mutable fast path inside the simulator only if needed, behind the same tests.
- The engine may differ from the Python sim in small ways (exact line of sight, hidden blockers) →
  change 3 must reproduce the Phase 0 numbers within a few points; differences get explained there.
