## Why

The owner wants the game always playable on a phone, with the real interface designed for phones
once the look was chosen (2026-12-18). The look is chosen (hybrid vault, `vault-style`), and the
owner approved the interface draft on 2026-12-19 ("Sì, costruiscila";
`/mnt/project-files/coreheist/art/interfaccia/`). The prototype HUD covers the board on a phone and
shows long texts all the time.

## What Changes

- Top bar: whose turn and its number out of 16, the turn clock (online), the two cores' state, and a
  menu button. The menu holds the rules, a note, the log, and the build line.
- Bottom, under the thumb: one hint line (on a phone a card's full text shows there only while the
  card is chosen), the selected unit's moves as pills (pass the core, shove, mark), the squad as three
  tokens (class letter, name, health, state), the hand as compact cards (kind and name), and a large
  round End turn button. On a phone the hand is a row of its own; on a wide screen it sits between
  squad and End turn.
- The log is a panel on the right on a wide screen and a drawer from the menu on a phone.
- The camera frames the board in the free space between the bars.
- Panels share the vault's glass look. Nothing changes in the rules or in what a seat sees.

## Capabilities

### New Capabilities

### Modified Capabilities

- `client`: the game screen's layout.

## Impact

`apps/client/index.html`, `src/style.css`, `src/hud.ts`, `src/main.ts`, `src/text.ts` (card kinds),
`src/render.ts` (framing between the bars), e2e selectors.
