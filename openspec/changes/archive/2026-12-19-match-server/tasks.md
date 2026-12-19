## 1. Server

- [x] 1.1 `@coreheist/server` package with Colyseus 0.18 (core, ws-transport)
- [x] 1.2 `MatchHost`: setup, submit, view per seat, no transport
- [x] 1.3 `MatchRoom`: seats, lobby, per-seat views as messages, refusals, reconnect for two minutes

## 2. Emulated players

- [x] 2.1 Emulated player on `@colyseus/sdk` driving the strong bot from received views
- [x] 2.2 Tests: whole match, dropped connection, ten matches at once; host views equal `view(state, side)`
- [x] 2.3 `emulate` command; 100 matches at once: all finished, results agree, no protocol problems

## 3. Try it

- [x] 3.1 Covered by the owner when `match-by-link` lets two browsers play (owner played online, 2026-12-19)
