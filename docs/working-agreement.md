# Working agreement

These rules exist because the first attempt produced 263 commits in seven days and a game that was
not fun. They apply to people and to AI agents alike.

1. **One change at a time.** A new OpenSpec change opens only when the previous one is archived, tested, and tried.
2. **The parking lot.** Every new idea goes to [parking-lot.md](parking-lot.md), not into the roadmap. It is reopened only at a gate.
3. **Gate before growing.** No work from the next phase starts before the current gate is passed. The owner decides.
4. **Every rule has a reason.** A gameplay change names the pillar it serves and the problem it fixes, seen in play or in simulation.
5. **Numbers come from the simulator.** A change to a number in the rules ships with the simulation report before and after.
6. **Specs and code change together**, in the same change. No audit after the fact.
7. **The rules live in one place.** `@coreheist/rules` is pure: no I/O, no clock, no `Math.random`, no DOM. Client, server, and simulator import it and never re-implement a rule.
8. **A seat sees only its view.** Anything shown to a player is derived from `view(state, side)`.
9. **Always playable on a phone.** Every client change keeps a match playable by touch on a phone, upright and sideways. The smoke test checks it. The final UI will be designed for phones; until then the prototype only has to fit.

## The AI's role

- Writes code and tests inside a change that has already been decided.
- Proposes, never decides: new rules, new screens, and phase changes go through the owner.
- Closes every change with a summary of what changed and what to try in play.
