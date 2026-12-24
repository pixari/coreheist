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

## 3. Screens outside the match (PR 3)

- [x] 3.1 A typed router in `app/router.ts` over the History API: routes live in `history.state` (no server rewrites, invite links keep `?match=`), the phone's back button goes back one screen, and a guard keeps a running match from being left by a swipe back
- [x] 3.2 The choices (map, day or night, squad, deck) as pure helpers in `match/choices.ts`, remembered on the device (`platform/storage.ts`) and read back only when still valid
- [x] 3.3 Screens from design-system components: home (squad, deck, opponent, map, one Play button, invite variant), squad and deck editors, match settings (map and light), lobby (connecting, waiting with the link, failed), result (outcome and the playtest note), rules; a shared `Frame` with the tab bar on top-level screens
- [x] 3.4 `app/Shell.tsx` draws the screen of the route from signals that the match controller (`app/main.ts`) writes; the old setup, lobby, result and rules panels are gone; the in-match menu gets "Leave match"
- [x] 3.5 Outside a match the board shows the chosen map with the squad at its base, behind the screens
- [x] 3.6 Every screen state has a story (accessibility checks) and a phone-size visual snapshot; behaviour tests for the screens, the choices and the router; the e2e leaves a match from the menu, checks a swipe back does not, and checks the squad is remembered
- [ ] 3.7 The owner plays from the new menu on a phone and a computer and says if the screens are right

## 4. Match on the phone (PR 4)

- [x] 4.1 Rules helpers for what the client shows before acting, read from the view only: `attackForecast` (damage, surprise, Aim, health left; equals the engine's damage) and `threatTiles` (where the enemies the side sees can strike next turn); the view tells which own units attack with surprise this turn (`turn.own.surprise`), and which carry Aim or a mark
- [x] 4.2 Two taps on touch: the first tap on a destination shows the path and its end, the first tap on an enemy shows the aim and the forecast; a second tap (or the Move or Attack button) acts. A mouse click acts at once and the hover shows the same preview
- [x] 4.3 The threat zone tints the tiles enemies can strike while a unit chooses its move
- [x] 4.4 `screens/match/MatchScreen.tsx` from design-system components: turn track and cores on top, the coach line (`match/coach.ts`), the unit's moves, End turn with the clock, the squad and the hand under the thumb; a card being played replaces the coach line with its rule, its targets glow on the board and the decoy's look is chosen there; the menu, log and note are sheets
- [x] 4.5 The old HUD is gone (`hud.ts`, `panels.ts`, `dom.ts`, its markup in `index.html` and its CSS); `style.css` keeps only the page under the screens
- [x] 4.6 Stories for each match state (your turn, unit selected, move and attack previews, card target, core stolen, their turn online, last seconds, the opponent's summary, menu, note); unit tests for the previews and the coach; the phone e2e checks that one tap only previews and the second moves
- [ ] 4.7 The owner plays a match on a phone and says if it is comfortable
- [x] 4.8 Phone quality pass (owner, 2026-12-24: "La versione mobile deve essere PERFETTA"): pinch zoom on phones; every control at least 44 px to the thumb; no text under 10 px; End turn in the squad's row so the board gets the height; the card prompt readable on a 375 px phone; menus and match held sideways; no page zoom from a pinch on the HUD or from focusing a text field on an iPhone; no long-press callout; e2e checks an iPhone SE and a phone held sideways

## 5. Wide screens (PR 5)

- [x] 5.1 Outside the match, on a wide window, the screen is a panel on the left with the main tabs at its top, and the board is framed beside it (`scene.setInsets` takes left and right); the home screen names the map over the board (owner, 2026-12-24: the tall narrow column looked like a cut-off modal)
- [x] 5.2 The match on a wide window: turn track and cores (with words) on top, the squad stacked at the bottom left, the coach line and hand in the middle, End turn at the bottom right, the latest events at the top right; sheets become a panel at the bottom right
- [x] 5.3 The size where the layout switches is a design token (`wide`), shared by the CSS and the board's framing
- [ ] 5.4 The owner plays on a computer and says if it looks like a real game

