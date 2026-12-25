# Decisions

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-18 | Classic turns (each side moves its whole squad), no alternating activations | Alternating activations felt bad in the first attempt |
| 2026-12-18 | Units are chosen apart from the deck; the deck holds only special cards | Keeps the deck simple |
| 2026-12-18 | One card per turn, no energy | Simplicity |
| 2026-12-18 | The only randomness is the card draw; combat has no dice | Uncertainty comes from the fog and the draw |
| 2026-12-18 | 1 v 1 between people; the bot exists for tests and practice | |
| 2026-12-18 | Browser first, designed for mobile; PWA before stores | Reach and iteration speed |
| 2026-12-18 | Live matches with a timer in v1; asynchronous later | |
| 2026-12-18 | Map 17 × 11 | Fog: a squad sees about a third of the map; 21 × 13 is too long |
| 2026-12-18 | Core 6 tiles from the base, 16 turns, Guardian 1 damage and move 3, the first player activates one unit on turn 1 | Phase 0 simulation: captures from 2% to ~60%, first player 44–51%, classes 44–55% |
| 2026-12-18 | Phase 0 runs in simulation, not on paper; the owner plays alone against the bot in Phase 1 | Owner's choice |
| 2026-12-18 | TypeScript everywhere; three.js (WebGPU) client; Colyseus self-hosted for Phase 2 | One rules library shared by client, server, simulator; strong visuals in the browser |
| 2026-12-18 | Art direction open (the three.js toon chess was liked, but not necessarily cartoonish) | Decided in an art phase with visual tests |
| 2026-12-18 | Two maps in play (`alpha`, `bravo` = Phase 0 maps m3, m4) | With the pedestal 6 tiles in, Phase 0 map m2 has only two disjoint routes; m0 starts at 44% for the first side; m1 has 31% draws |
| 2026-12-18 | Decoys take a class chosen by their owner; a card on a tile with a hidden enemy is spent with no effect; Throw ignores enemies the thrower cannot see | No rule may reveal hidden information by being rejected |
| 2026-12-19 | Phase 1 gate passed; Phase 2 (minimal multiplayer) starts | Owner played the prototype: "I like the game… a good first version" |
| 2026-12-19 | Turn timer in multiplayer: 30 seconds per turn in total, then the turn ends | Owner: nobody can stall a match |
| 2026-12-19 | Phase 2 gate taken as passed without outside players; `invite-kit` is postponed until players are invited | Owner: "players will come; let's continue as if it had worked" |
| 2026-12-19 | Phase 3 starts with generated maps and modifiers | Owner's pick; it was in the keep list from the start |
| 2026-12-19 | The client gets a layered architecture, a design system (tokens, Preact components, Storybook) and a dedicated phone interface before new screens | Owner: the game needs solid frameworks, a design system, Storybook, modern code organization, testability and maintainability; the prototype client was hand-built DOM |
| 2026-12-19 | Page analytics with the owner's self-hosted Umami (analytics.pixari.dev), production builds only, counted only on coreheist.com | Owner's request; Umami sets no cookies; the CSP allows only that origin |
| 2026-12-25 | A statistics page for the owner behind the notes token, and match events in Umami; guests get no identifier | Owner's request, before inviting players |
| 2026-12-24 | After the visual pass: accounts with match history, then Elo, then matchmaking | Owner approved the order; matchmaking without players only makes people wait |
| 2026-12-25 | Accounts, Elo and matchmaking are built one after the other, now | Owner's call ("fai tutto"); the accounts keep their daily copy on the server, without one outside it |
| 2026-12-24 | Accounts plan approved; public names are made by the game, not typed by the player | Nothing to moderate; free nicknames can be added later |
| 2026-12-24 | The site says it is a beta and asks for feedback, with a form on the site itself. Proposed with it, for the owner to confirm in the pull request: no landing page before the menu, no contact field, and the about page says that matches are recorded | Owner: the site must be complete too, say it is a beta and ask for feedback with a nice form |
