## 1. Foundation (PR 1)

- [ ] 1.1 Move the current modules into `app`, `screens`, `match`, `board`, `ui`, `platform` with no behaviour change; e2e unchanged and green
- [ ] 1.2 Lint rule for layer boundaries (`eslint-plugin-boundaries`), with a test file proving a forbidden import fails
- [ ] 1.3 Preact, signals and the Vite preset; the app entry renders through Preact while the old HUD still works inside it
- [ ] 1.4 `ui/tokens.ts` as the single source; CSS custom properties generated from it; the vault theme reads its colours from it
- [ ] 1.5 Self-hosted fonts (latin subsets), CSP unchanged, online e2e still sees no CSP violation
- [ ] 1.6 `docs/architecture/client.md` and CLAUDE.md point agents to the layer rules

## 2. Design system (PR 2)

- [ ] 2.1 Storybook with the Preact framework, a11y addon, phone and desktop viewports; `pnpm --filter @coreheist/client storybook`
- [ ] 2.2 Primitives: Panel, Button, IconButton, Chip, Segmented, Sheet, TabBar, Meter, Toast, each with stories and tests
- [ ] 2.3 Catalogs (cards, kinds, classes) and the icon registry, with a completeness test over all `CardId` and `ClassId`
- [ ] 2.4 Game components: CardFace, UnitBadge, UnitCard, TurnTrack, CoreStatus, EndTurnButton, Coach, IntelStrip, ActionBar, HandRow
- [ ] 2.5 Stories run as tests in `pnpm check`; Playwright visual snapshots at phone size in CI
- [ ] 2.6 The owner looks at the Storybook build and says if the pieces look right
