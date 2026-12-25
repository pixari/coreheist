# Client architecture

Status: proposed in `openspec/changes/client-architecture` (2026-12-19). Once the change is archived
this file is the rule book for `apps/client`, for people and AI agents alike.

## Why this exists

The client began as a Phase 1 prototype: about 2,700 lines of TypeScript that build the DOM by hand,
plus one stylesheet. That was right while the interface was provisional ("game first"). The look
(vault) and the phone-first direction are now decided, and the owner wants a dedicated phone
interface. Building it on prototype code would turn a small debt into a large one. The rules
package, the simulator and the server are already layered and tested; this document gives the client
the same standard.

## Principles

1. **One direction of dependencies.** Each layer imports only the layers below it. A lint rule
   enforces it, so a wrong import fails `pnpm check`.
2. **Logic without the DOM.** Everything that decides something (what a tap does, what a turn summary
   says, which tiles light up) lives in plain TypeScript and is tested in Node.
3. **Components without the game.** Design-system components get plain props. They don't know about
   sessions, the server or the match state, so each one can be shown in Storybook alone.
4. **One source for every look decision.** Colours, type, spacing, corner cuts, shadows and motion
   come from the design tokens. The 3D theme reads the same tokens.
5. **Data, not markup.** Card faces, class badges and icons come from catalogs keyed by the rules'
   ids. A new card is a catalog entry, and a test fails if any card or class lacks one.
6. **Phone and desktop are separate layouts** over the same state and the same components, not one
   layout squeezed by breakpoints.
7. **The game always works.** The migration goes in steps; after each one the e2e match on a phone
   still passes.

## Layers

```
apps/client/src/
  app/        entry point, screen router, form factor, error boundary
  screens/    one folder per screen: home, loadout, setup, lobby, match, result, rules
  match/      the match without the DOM: local and online sessions, interaction state machine,
              wording, turn summary, previews; exposes signals
  board/      three.js: scene, camera, picking, themes (vault); gets a view and highlights,
              emits tile taps
  ui/         the design system: tokens, components, icons, catalogs (cards, classes, kinds)
  platform/   browser services: notes, recordings, build info, storage, audio, haptics, endpoints
```

Allowed imports (anything not listed is refused by lint):

| Layer | May import |
| --- | --- |
| `app` | `screens`, `match`, `board`, `ui`, `platform` |
| `screens` | `match`, `board`, `ui`, `platform` |
| `match` | `platform`, `@coreheist/rules`, `@coreheist/sim`, `@colyseus/sdk` |
| `board` | `ui/tokens`, `@coreheist/rules` (types and pure helpers), `three` |
| `ui` | `ui` itself, `@coreheist/rules` types only |
| `platform` | nothing in the client |

`screens` never call `three` directly and `board` never touches Preact.

The rule lives in `eslint.config.mjs` (`clientLayers()`), and `apps/client/test/layers.test.ts` proves
that it refuses what this table refuses. When two layers must agree on a shape that neither may
import from the other (for example the board's `Highlights` and the match's tile highlights), each
declares it and `app/` connects them; TypeScript checks that the shapes match where they meet.

## Technology

| Need | Choice | Why |
| --- | --- | --- |
| Components | Preact + `@preact/preset-vite` | About 4 KB, JSX with types, mature, first-class Storybook support |
| State | `@preact/signals` | Fine-grained updates without a store library; signals also work in plain TS (`match/`) and in Node tests |
| Styles | CSS Modules next to each component, values only from token variables | Scoped styles, no runtime, works with the strict CSP |
| Tokens | `ui/tokens.ts`, turned into CSS custom properties at start-up | One typed source for CSS and three.js |
| Icons | `lucide-preact`, one import per icon, through `ui/icons.ts` | Tree-shaken, consistent stroke style, one registry |
| Fonts | Chakra Petch (display) and Inter (text), self-hosted with `@fontsource` | No third-party requests; the CSP stays `self` |
| Routing | A small typed router in `app/router.ts` over the History API; routes live in `history.state`, not the path | Six screens don't need a library; the phone's back button works; the server needs no rewrites |
| Gallery | Storybook (`@storybook/preact-vite`) with the a11y addon | Every component and screen state seen and reviewed alone |
| Tests | Vitest (Node) for `match/` and catalogs; Vitest + Testing Library + happy-dom for components; Storybook stories run as tests; Playwright for visual snapshots and the full e2e | Each layer tested at the cheapest level that catches its bugs |

## Design system

- **Tokens:** colour (team, kinds, states, surfaces), type scale (display and text), spacing (4 px
  grid), radii and corner cuts, borders, glows, z-index layers, durations and easing, safe-area
  insets, touch target minimum (44 px).
- **Primitives:** `Panel` (chamfered, with an edge tone), `Button` (primary, secondary, ghost,
  danger), `IconButton`, `Chip`, `Segmented`, `Sheet` (from the bottom, with a grab handle),
  `TabBar`, `Meter` (pips and bars), `Toast`.
- **Game components:** `CardFace` (full, compact, slot), `UnitBadge`, `UnitCard`, `TurnTrack` (16
  segments and the alarm turn), `CoreStatus`, `EndTurnButton` (with the clock), `Coach` (one
  instruction line), `IntelStrip` (turn summary), `ActionBar`, `HandRow`.
- **Catalogs:** `cards.ts` (id to kind, icon, short text), `kinds.ts` (kind to colour token and
  icon), `classes.ts` (class to icon and stat bars). Wording stays in `match/text.ts`.

Every component has stories for each state (idle, selected, disabled, done, danger) at phone and
desktop sizes.

## Tests and checks

- `pnpm check`: lint (with layer boundaries), typecheck, all Vitest suites, Storybook stories as
  tests.
- `pnpm --filter @coreheist/client e2e`: the full local and online matches on desktop and on a phone,
  as today.
- Visual snapshots: Playwright captures each story at phone size and compares it to committed images;
  a change to an image is reviewed in the PR.
- Catalog completeness: every `CardId` and `ClassId` has an icon, a kind and a face.
- Bundle budget: the main bundle may not grow by more than an agreed size without a note in the PR.

## How the screens are wired

- `app/main.ts` is the controller: it owns the session, the bot's timer and the board, and writes
  signals in a `ShellModel` (the route, the choices, the lobby, the ending, a toast, and during a
  match the `hud` and the `clock`).
- `app/Shell.tsx` reads those signals and draws the screen of the route. Screens get plain props and
  callbacks; they never reach the session or the board. `ShellActions` is what they can ask for.
- The match screen (`screens/match/MatchScreen.tsx`) draws the `hud` signal: the view, the input
  state, the coach line (`match/coach.ts`, pure and tested) and the opponent's summary. Its
  `MatchActions` are the only way back to the controller; `layout` reports where the top bar ends and
  the squad starts, so the controller frames the board between them.
- The account lives in `app/account.ts`: who is signed in, and the actions of the account screen, over the
  requests in `platform/account.ts`. The session is a cookie that scripts cannot read, so the page learns who
  is signed in by asking the server. `model.callsign` is the account's name, or the device's for a guest.
- Past matches live in `app/history.ts`, over the request in `match/history.ts`: read from the newest at every
  visit to the history screen, a page at a time.
- Finding an opponent is `match/search.ts`: a place in the server's `queue` room until it names a match, which
  is then joined like an invited one (`OnlineSession.found` tells them apart: no link, and "New match" searches
  again). Leaving the waiting screen ends the search.
- Input is pure (`match/input.ts`): `clickTile(view, state, tile, { confirm })` returns the next state
  and the intent to send. With `confirm` (touch) a first tap returns a `preview` instead of acting.
- Behind a screen the board shows the chosen map as a still backdrop (`scene.backdrop`): it is drawn
  only after it changes, so a phone's battery and a slow machine's main thread are spared.
- A new screen is a folder in `screens/` with its component, its `.module.css`, stories in
  `screens/Screens.stories.tsx` and a route in `app/router.ts`.

## Sound

- `platform/audio.ts` is the engine: synthesised Web Audio, no files, no game imports. Recipes live in one table.
- `match/sounds.ts` turns the view's new events into cues; it is pure and unit tested. It never sounds what the view does not show.
- Timing comes from the board's own numbers (`board/moments.ts`), passed in by `app`, since `match` may not import `board`.
- Effects and Music are separate switches, remembered on the device; nothing plays before the first tap or key.

## Online duel

- Names are call signs from the shared lists in `@coreheist/rules` (`callsign`, `isCallsign`); no screen takes typed names, and the server drops anything the lists do not make.
- Quick signals travel as ids (`SIGNAL_IDS`); `match/text.ts` words them.
- The face-off and the turn banner live in `screens/match/Overture.tsx`; `HudState.intro` says when to show the face-off.
- A rematch keeps the room: `OnlineSession` raises `restarted()` on the new match's first view, and `app` resets everything that belonged to the last match.

## Phone rules

Every screen is checked against these on a small phone (iPhone SE, 375 × 667), a large one and a
phone held sideways:

- Nothing a person touches is smaller than 44 px to the thumb (`--touch`); a chip may look smaller
  if its hit area reaches it.
- No text under 10 px, and 10 px only for uppercase labels; body text is 12 px or more.
- A text field is 16 px or more: an iPhone zooms the whole page when a smaller field gets the focus.
- The page never zooms: a pinch over the HUD is blocked (`gesturestart`), the board has its own zoom.
- Heights use `dvh`, and edges respect `env(safe-area-inset-*)`.
- The board keeps the room between the bars: a new control in the match goes in an existing row.

The phone e2e checks an iPhone SE and a phone held sideways for controls off screen or under 40 px.

## Working on components

- `pnpm --filter @coreheist/client storybook` opens the gallery on port 6006.
- A new component gets a `.module.css`, stories for each of its states, and a behaviour test in
  `test/ui/` when it has behaviour.
- Its stories must pass the accessibility checks (`a11y: { test: 'error' }`).
- When a component's look changes on purpose, its snapshot must be regenerated **in CI**: images
  made on another machine differ by a few percent in text rendering. Add the label
  `update-snapshots` to the pull request; the `visual-snapshots` workflow regenerates the images on
  the branch and commits them. Look at them before merging. (`pnpm --filter @coreheist/client test:visual` runs them
  locally, but local images differ; don't commit them.) `pnpm check` skips this project outside CI.
- Screens import the design system from `ui/index.ts` only.

## Migration, one PR at a time

1. **Foundation:** folders and layer lint (moving current code with no behaviour change), Preact and
   signals, tokens shared with the vault theme, self-hosted fonts.
2. **Design system:** Storybook, primitives, game components, catalogs, visual snapshots.
3. **Screens outside the match:** home, loadout (squad and deck), setup, lobby, result, rules, and the
   router.
4. **Match on the phone:** the thumb-zone layout, the two-tap move with a path preview, the attack
   preview, card targets on the board, the threat zone, the turn track.
5. **Match on the desktop:** the same parts in a wide layout.
6. **Clean-up:** what is left of the prototype (the old HUD modules went with step 4; `style.css`
   keeps only the page under the screens) and a last pass on the layer rules.

Each step keeps the e2e match green and is played by the owner before the next one starts.
