## Context

See `docs/architecture/client.md` for the full design: principles, layers, allowed imports,
technology choices, the design system inventory, tests, and the migration plan.

## Decisions

- **Preact over React or a vanilla DOM.** Size matters on phones; Preact gives JSX, types and
  Storybook support at about 4 KB. Vanilla DOM can't keep many component states readable.
- **Signals over a store library.** Signals work in plain TypeScript, so `match/` stays DOM-free and
  testable in Node while the UI subscribes to the same values.
- **CSS Modules over CSS-in-JS.** No runtime cost and no `unsafe-inline` styles, so the CSP stays
  strict.
- **Tokens in TypeScript.** The 3D theme needs numbers, CSS needs variables; one typed file feeds
  both.
- **No router library.** Five screens and the History API are enough.
- **Visual snapshots in CI with Playwright,** not a hosted service: no account, no data leaves the
  repo.

## Risks

- A large move can break things quietly. Mitigation: step 1 moves files with no behaviour change and
  must pass the unchanged e2e; each later step is played by the owner.
- Snapshot images differ between machines. Mitigation: snapshots are taken only in CI's Linux image
  and fonts are self-hosted.
- Preact 11 and Storybook 11 are recent majors. Mitigation: pin exact versions and check the
  Storybook Preact framework works with Vite 8 in step 1 before committing to it.
