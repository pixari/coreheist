# Roadmap

Work moves through five phases. Between two phases there is a gate, and the owner decides whether it is passed.
No phase has a date: a phase ends when its gate is passed.

| Phase | What | Gate to leave it |
| --- | --- | --- |
| 0. Rules and simulation | Rulebook v0.1, throwaway Python simulator with role bots | Metrics in range in simulation, no ambiguous rule. **Passed 2026-12-18.** |
| 1. Rules engine and local prototype | `@coreheist/rules`, TypeScript simulator, three.js client against the bot, no server | Metrics in range, and 10 matches by the owner against the bot after which they want to play again |
| 2. Minimal multiplayer | Authoritative server (Colyseus, self-hosted), fog on the server, a match by link, no accounts | 20 outside players, at least half play a second match |
| 3. Depth | More cards and classes, generated maps with modifiers, practice bot | Players come back without being invited |
| 4. Platform | Accounts, matchmaking, rating, replays, site | Only what players ask for, in the order they ask |

## Health metrics (simulation)

| Metric | Target |
| --- | --- |
| Matches with a winner (capture or elimination) | ≥ 85% |
| Wins by capture | ≥ 50% |
| The side that starts wins | 45–55% |
| Every class (share of wins of squads that include it) | 44–56% |
| Turns per player, median | 8–12 |

## Phase 1, in order

1. `repo-foundation`: monorepo, CI, OpenSpec, the rulebook as specs.
2. `rules-engine`: state, intents, fog, cards and maps as data; `apply` and `view`.
3. `simulator`: role bot and metrics in TypeScript; must reproduce the Phase 0 numbers; a stronger bot (coordinated attacks, escort).
4. `client-vs-bot`: three.js board with simple shapes, one human against the bot, fog enforced by `view`.
5. `playtest-kit`: the prototype online, a one-tap note after each match.

Phase 0 results: rulebook v0.1 (the Python simulator lives in the project files). Simulation reports: [docs/simulation](simulation/).
