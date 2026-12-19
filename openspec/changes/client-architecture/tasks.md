## 1. Foundation (PR 1)

- [x] 1.1 Move the current modules into `app`, `screens`, `match`, `board`, `ui`, `platform` with no behaviour change; e2e unchanged and green
- [x] 1.2 Lint rule for layer boundaries (`@typescript-eslint/no-restricted-imports` per layer), with a test proving a forbidden import fails
- [x] 1.3 Preact, signals and the Vite preset; the app entry renders through Preact while the old HUD still works inside it
- [x] 1.4 `ui/tokens.ts` as the single source; CSS custom properties generated from it; the vault theme reads its colours from it
- [x] 1.5 Self-hosted fonts (latin subsets), CSP unchanged, online e2e still sees no CSP violation
- [x] 1.6 `docs/architecture/client.md` and CLAUDE.md point agents to the layer rules

- [ ] 1.7 The owner plays a match and finds nothing changed except the fonts and slightly adjusted colours

- [x] 1.8 Desktop camera (owner, 2026-12-19: "con il trackpad non riesco a ruotare"): a left drag or one finger on a trackpad turns the board, a two-finger sideways swipe turns it, a pinch or scroll zooms, the right button pans; keys ← → / Q W turn, ↑ ↓ tilt, + − zoom, R resets, 1 2 3 select a unit; listed in the rules panel; checked in the smoke test
- [x] 1.9 The owner's Umami analytics in production builds, counted only on coreheist.com; the CSP allows only analytics.pixari.dev besides the site itself

## 2. Design system (PR 2)

- [x] 2.1 Storybook with the Preact framework, a11y addon, phone and desktop viewports; `pnpm --filter @coreheist/client storybook`
- [x] 2.2 Primitives: Panel, Button, IconButton, Chip, Segmented, Sheet, TabBar, Meter, Toast, each with stories and tests
- [x] 2.3 Catalogs (cards, kinds, classes) and the icon registry, with a completeness test over all `CardId` and `ClassId`
- [x] 2.4 Game components: CardFace, UnitBadge, UnitCard, TurnTrack, CoreStatus, EndTurnButton, Coach, IntelStrip, ActionBar, HandRow
- [x] 2.5 Stories run as tests in `pnpm check`; visual snapshots at phone size, generated and checked in CI (`visual-snapshots` workflow, label `update-snapshots`)
- [ ] 2.6 The owner looks at the Storybook build and says if the pieces look right
