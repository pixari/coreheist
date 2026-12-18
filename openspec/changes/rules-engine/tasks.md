## 1. Foundations

- [x] 1.1 Types for config, state, intents, events, results, and views
- [x] 1.2 Seeded PRNG (sfc32) with state in the match; shuffle and id helpers
- [x] 1.3 Ruleset data: classes, card catalog, constants (hand 5, turns 16, pedestal offset 6)
- [x] 1.4 Maps as data: parser, mirror check, three-routes check; the five Phase 0 maps

## 2. Rules

- [x] 2.1 `createMatch`: squads and decks validated, seeded opening, second player's extra card
- [x] 2.2 Turn flow: start of turn (returns, draw, discard), activations, first-turn limit, end of turn
- [x] 2.3 Movement: half-step costs, planned paths, ally pass-through, hidden blockers, carrier pace, split moves
- [x] 2.4 Sight: exact line of sight, shared sight, silence, smoke, barricades, scans, last known positions
- [x] 2.5 Combat: adjacent attacks, surprise, shield, aim, assault, downs and returns
- [x] 2.6 Core: take, carry, drop, recover, pass, capture, public alarm
- [x] 2.7 End: turn limit, variant B alarm (carrier reveal, no returns, elimination), recorded result
- [x] 2.8 Cards: the twelve effects, targets checked from the side's view, announcements

## 3. Views and checks

- [x] 3.1 `view(state, side)` with per-audience events
- [x] 3.2 A leak test: scripted and random matches where no view ever holds an unseen enemy or a decoy's nature
- [x] 3.3 Determinism, JSON round trip, and input immutability tests
- [x] 3.4 One scenario test per spec scenario

## 4. Close

- [x] 4.1 `pnpm check` and `openspec validate --all --strict` green
- [ ] 4.2 Owner tries it: nothing to play yet; read the PR summary of rules made precise and confirm them
