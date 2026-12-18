## 1. App

- [x] 1.1 `apps/client`: Vite, TypeScript, three.js; `pnpm dev` and `pnpm build`; lint and typecheck in `pnpm check`
- [x] 1.2 `session.ts`: match, human side, bot, `view()`, `submit`, `botStep`; tests
- [x] 1.3 `input.ts`: selection, move, attack, pass, cards and targets, discard, end turn; tests

## 2. Screen

- [x] 2.1 Setup screen: map, squad, deck, random options, validation
- [x] 2.2 Board scene from the view: tiles, walls, slow, bases, pedestals, cores, units, decoys, smoke, barricades, fog, last known
- [x] 2.3 Highlights, hover, selection; move tweening
- [x] 2.4 Overlay: turn, hand, card targeting, unit panel, log, errors, end turn, rules panel
- [x] 2.5 The bot's turn, paced; result screen and play again

## 3. Checks

- [x] 3.1 Browser smoke test (Playwright, headless Chromium): load, start a random match, move a unit, end the turn, see the bot play
- [x] 3.2 `pnpm check` and `openspec validate --all --strict` green

## 4. Close

- [ ] 4.1 Owner tries it: open the client (`pnpm dev`, or the prototype page linked in the PR), play one full match against the bot, and say what felt wrong or slow
