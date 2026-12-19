## Why

The owner wants a polished, dedicated phone interface and asked for a modern, maintainable client:
"framework solidi, design system, storybook, organizzazione molto moderna del codice, astrazione,
testabilità, mantenimento" (2026-12-19). The client is still prototype code (hand-built DOM, one
stylesheet). The interface drafts v2 (`/mnt/project-files/coreheist/art/schermate/`) need many
component states that the prototype code can't hold cleanly. The rules, simulator and server are
already layered and tested; the client must reach the same standard before new screens are built.

## What Changes

- A layered client (`app`, `screens`, `match`, `board`, `ui`, `platform`) with import boundaries
  enforced by lint. Described in `docs/architecture/client.md`.
- Preact with signals for the interface; three.js stays for the board.
- A design system: typed tokens shared by CSS and the 3D theme, self-hosted fonts, an icon registry,
  primitives and game components, and catalogs that build card faces and class badges from the rules'
  ids.
- Storybook as the component gallery, with stories run as tests and visual snapshots at phone size.
- A migration in six PRs, each keeping the e2e match green; the prototype modules are deleted at the
  end.
- This change covers steps 1 and 2 (foundation and design system). The screens and the match layouts
  follow as their own changes.

## Capabilities

### New Capabilities

### Modified Capabilities

- `client`: how the client is built and checked (no change to gameplay or to what a seat sees).

## Impact

- `apps/client`: new folders, new dependencies (preact, @preact/signals, @preact/preset-vite,
  lucide-preact, @fontsource fonts, storybook, testing library, happy-dom), CSS Modules.
- `eslint.config.mjs`: layer boundaries for the client.
- `apps/client/src/board/themes/vault.ts` (was `src/themes/vault.ts`): colours come from the tokens.
- CI: Storybook tests and visual snapshots join `pnpm check`.
- Bundle size grows by about 10 KB (Preact, signals) plus fonts (latin subsets only).
