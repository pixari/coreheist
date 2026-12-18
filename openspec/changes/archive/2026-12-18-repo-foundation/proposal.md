## Why

Phase 1 starts from an empty repository. Before any engine code, the project needs its working rules,
its tooling, and the Phase 0 rulebook (v0.1) written as specs, so every later change has a source of truth.

Pillar: all four (the specs encode them). Phase: 1.

## What Changes

- pnpm monorepo in TypeScript with Vitest, ESLint, and CI (lint, typecheck, tests, OpenSpec validation).
- `@coreheist/rules` package, empty but with the purity lint rules (no I/O, clock, `Math.random`, DOM).
- Docs: vision, roadmap with gates and metrics, working agreement, lessons, decisions, parking lot; `CLAUDE.md`.
- Specs for the rulebook v0.1: match-setup, turn, movement, vision, combat, core, cards, match-end, maps.
- The Phase 0 Python simulator as a reference in `tools/sim-v0`.

## Non-goals

- No engine code (that is `rules-engine`), no client, no server.

## Impact

New repository content only.
