# Roadmap

Work moves through five phases. Between two phases there is a gate, and the owner decides whether it is passed.
No phase has a date: a phase ends when its gate is passed.

| Phase | What | Gate to leave it |
| --- | --- | --- |
| 0. Rules and simulation | Rulebook v0.1, throwaway Python simulator with role bots | Metrics in range in simulation, no ambiguous rule. **Passed 2026-12-18.** |
| 1. Rules engine and local prototype | `@coreheist/rules`, TypeScript simulator, three.js client against the bot, no server | Metrics in range, and 10 matches by the owner against the bot after which they want to play again. **Passed 2026-12-19** (owner: "a good first version"). |
| 2. Minimal multiplayer | Authoritative server (Colyseus, self-hosted), fog on the server, a match by link, no accounts | 20 outside players, at least half play a second match. **Passed by the owner's decision 2026-12-19**: multiplayer works (two browsers, emulated players on the live server); outside players will come later. |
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

## Phase 2, in order

Goal: two people play a match by link, with the server deciding everything. No accounts, no lobby.

1. `turn-summary`: a box that says, in a few lines, what happened in the last turn (yours and the opponent's), from `view` only. Needed as soon as the opponent is a person.
2. `match-server`: authoritative server (Colyseus, self-hosted next to the site). It holds the state, applies intents with `@coreheist/rules`, and sends each seat only `view(state, side)`. Reconnect after a dropped connection.
3. `match-by-link`: create a match, share the link, the second player joins; both pick squad and deck; a turn timer ends a turn that runs out, so nobody can stall.
4. `invite-kit`: deploy, a short how-to-play, and counters for the gate (matches started, finished, players who play a second match).

The bot stays for practice and for the simulator. Before inviting people, bots play through the real server as emulated players (two clients per match, many matches at once): they check fog leaks, reconnects and the 30-second turn timer. Only real people can say whether it is fun.

## Phase 4, in order

Agreed with the owner on 2026-12-24. It starts when the visual pass (zoom, graphics, sound) is finished.

1. `accounts`: random ID and password, no email, optional passkey, match history. Plan: `openspec/changes/accounts`.
2. `rating`: Elo from 1000, on online matches. Plan approved on 2026-12-24.
3. `matchmaking`: find an opponent, with the bot when nobody is found. On 2026-12-25 the owner asked for it now,
   without waiting for the first invited players.

All three are built and online since 2026-12-25. Their changes close when the owner has tried them.
