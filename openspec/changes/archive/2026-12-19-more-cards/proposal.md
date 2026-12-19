## Why

Phase 3 (depth), third step, agreed with the owner on 2026-12-19: more cards, because the deck is the
heart of the squad and twelve cards give few real choices. The owner's principle: deeper and more fun,
not more complicated. Each new card does one thing, and each gives a reason not to rush head-on.

Pillars: tactical depth, simple rules, fog is fair. Phase: 3 (depth).

## What Changes

- **Mine** (area denial): a hidden mine stops the first enemy that steps on it, for 1 damage.
- **Hook** (positioning): pull a seen enemy 2–3 tiles in a straight line next to your unit; a carrier
  drops the core. Answers the lone runner sprinting home.
- **Swap** (positioning and attack): two of your units within 5 trade places; a carrier takes the
  core along, but never straight onto a base tile. This keeps captures up (the owner: captures must
  not drop); a first draft without it cut captures by 4 points.
- The catalog grows from 12 to 15 cards; deck size (8) and copies (2) stay.
- **Strong bot** plays the three cards (hook a carrier in line, swap the carrier forward or a unit about to fall, defender
  mines the approach to its pedestal) and no longer tries to mark an enemy its Scout cannot see.
- **Simulation** before and after, with each card's win rate when it is in the deck:
  docs/simulation/2026-12-19-more-cards.md.
- **Client**: card texts, targeting (Hook and Swap use the selected unit), own mines drawn as small red
  discs, log lines.

## Capabilities

### New Capabilities

### Modified Capabilities

- `cards`: three tactical cards.

## Impact

`packages/rules` (types, ruleset, engine, view, tests), `packages/sim` (bot), `apps/client`.
