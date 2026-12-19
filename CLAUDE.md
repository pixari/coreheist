# CoreHeist: notes for agents

Read [docs/working-agreement.md](docs/working-agreement.md) before any change. In short:

- One OpenSpec change at a time (`openspec/changes`). Do not start work that no open change covers.
- New ideas go to `docs/parking-lot.md`, never straight into code or the roadmap.
- `packages/rules` is pure and deterministic: no I/O, no clock, no `Math.random`, no DOM. Everything else imports it.
- A change to a rule number ships with a simulation report before and after.
- What a player sees comes from `view(state, side)` only.
- The client follows [docs/architecture/client.md](docs/architecture/client.md): layers, allowed imports, design tokens, components with stories.
- The client stays playable on a phone by touch (`pnpm --filter @coreheist/client e2e` checks it).
- The owner (pixari) writes in Italian; specs and code are in English.

Commands: `pnpm install`, `pnpm check` (lint, typecheck, tests).
