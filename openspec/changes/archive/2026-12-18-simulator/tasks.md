## 1. Shared movement

- [x] 1.1 Path search in its own module, used by the engine
- [x] 1.2 `moveLeft` per own unit in the view; `moveOptions(view, unit)`
- [x] 1.3 Tests: options accepted by the engine, hidden enemies do not change them

## 2. Simulator package

- [x] 2.1 `@coreheist/sim` package: bot interface, match runner with rejection count and timing
- [x] 2.2 Role bot from Phase 0: roles, goals, attacks, core handling, card heuristics
- [x] 2.3 Metrics and report with target ranges; command line `pnpm sim`
- [x] 2.4 Tests: determinism by seed, bots never receive the state, near-zero rejections

## 3. Numbers

- [x] 3.1 Measure time per match; optimise the engine only if a 400-match run is too slow
- [x] 3.2 Reproduce Phase 0 on `alpha` and `bravo`; write the report in `docs/simulation/`
- [x] 3.3 Stronger bot: focus, escort, caution, defender at the pedestal; strong against role report
- [x] 3.4 Health metrics with the stronger bot on both sides
- [x] 3.5 Delete `tools/sim-v0`

## 4. Close

- [x] 4.1 `pnpm check` and `openspec validate --all --strict` green
- [x] 4.2 Owner tries it: run `pnpm sim --map alpha --n 200` (or read the report in the PR) and decide whether the numbers are good enough to build the client on
