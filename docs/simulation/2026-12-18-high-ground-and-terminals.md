# Simulation report: high ground, leap and terminals (2026-12-18)

Change `high-ground-and-terminals`. Rules v0.1 plus the new tiles, variant B, no modifier, strong bot on
both sides, random squads and decks, 2000 matches per row (seeds 11–14, 500 each). "Before" is the
current maps with the bot's new skills switched off (`--a strong-no-heights-no-terminals`), which plays
exactly like the bot before this change.

## Why

The owner: "I know the opponent will come at me head-on, all together, and I must do the same."
Spread measures the opposite: the share of turn ends where a side has a unit at least 5 steps from
its nearest ally.

## Summary

- High ground is what works. With two high tiles on each flank, spread goes up from 18% to 34% (alpha)
  and from 22% to 30% (bravo), and eliminations fall from 32% to 23% (alpha) and from 40% to 33% (bravo).
  Captures rise on both maps (alpha 54% → 63%, bravo 44% → 48%).
- Terminals alone change little: the bot stops on one about once a match. Next to the high ground
  they add a second reason to go to the flank, so they stay.
- Off target, to watch in play: Runner squads win 58.7% on alpha (target ≤ 56%), Scout squads 43.9%
  on alpha (≥ 44%), the starting side 44.9% on bravo (≥ 45%), and draws on bravo are 19.2% (< 20%).
- No rule number changed besides the new rules; the old layouts are replaced.

## Chosen layout

Each map gets, on both flanks and mirrored, a terminal and a high tile side by side in row 1 (and row 9):

```
alpha row 1   #.............~##   →   #....T^...^T..~##
bravo row 1   .#.#.#.#.####~..#   →   .#.#.T^#.#^T#~..#
```

Both maps keep their routes (alpha 3, bravo 4 tile-disjoint routes per side).

## Before and after

| Map | | Captures | Elim. | Draws | Starting side | Spread | Leaps / match | Terminal stops / match | Runner | Scout | Guard |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| alpha | before | 54.2% | 32.4% | 13.5% | 47.4% | 17.9% | 0 | 0 | 55.9% | 45.2% | 50.6% |
| alpha | after | 62.5% | 22.6% | 14.8% | 45.4% | 33.5% | 0.26 | 0.70 | 58.7% | 43.9% | 47.5% |
| bravo | before | 44.1% | 40.1% | 15.8% | 46.5% | 22.1% | 0 | 0 | 53.3% | 45.7% | 51.9% |
| bravo | after | 47.9% | 32.9% | 19.2% | 44.9% | 30.4% | 0.30 | 0.83 | 54.8% | 46.2% | 48.4% |

## Layouts tried (alpha / bravo)

| High ground (and mirror) | Terminals | Captures | Elim. | Spread | Starting side |
| --- | --- | --- | --- | --- | --- |
| (7,2) (9,2) | none | 64% / 48% | 24% / 33% | 23% / 24% | 47% / 43% |
| none | (8,0) | 54% / 44% | 33% / 40% | 18% / 22% | 48% / 47% |
| none | (5,1) (11,1) | 54% / 46% | 32% / 37% | 19% / 25% | 47% / 46% |
| (7,2) (9,2) | (5,1) (11,1) | 64% / 46% | 24% / 36% | 24% / 26% | 48% / 43% |
| (8,2) | (5,1) (11,1) | 62% / 49% | 26% / 33% | 24% / 27% | 47% / 44% |
| **(6,1) (10,1)** | **(5,1) (11,1)** | **63% / 48%** | **23% / 33%** | **34% / 30%** | **45% / 45%** |
| (5,3) (11,3) | (5,1) (11,1) | 54% / 41% | 29% / 40% | 19% / 26% | 47% / 45% |

## How the bot plays the new rules

- A lookout (the Scout, or another non-Runner attacker) heads for the high tile that best combines
  distance from it and view of the enemy pedestal, while the enemy core is still on its pedestal.
- Any unit that starts on high ground considers leaping next to a visible enemy, with the surprise
  bonus, and prefers it slightly to walking.
- Attackers take a detour of up to 4 steps over a terminal they have not used yet when the hand has
  fewer than five cards.

## Follow-up: low obstacles you can climb (same day)

In play the owner tried to climb the dark blocks: four high tiles on the flanks were too few and too
hard to see. Four wall tiles per map (two and their mirrors) became high ground, drawn as sand-coloured
crates with a bright rim; the tall dark blocks stay walls.

| Map | Walls turned into high ground (and mirror) | Captures | Elim. | Draws | Starting side | Spread | Runner | Scout | Guard |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| alpha | (9,0) (12,2) | 67.2% | 17.8% | 15.0% | 46.1% | 31.9% | 58.7% | 43.9% | 46.6% |
| bravo | (7,0) (12,2) | 57.8% | 26.2% | 16.1% | 44.5% | 34.3% | 57.0% | 45.7% | 47.1% |

Tried and dropped: turning walls next to the centre into high ground ((4,3) and (10,2)/(4,4)) opened
the middle again: spread fell to 18–28% and bravo's draws went over 20%.
Bravo now passes the capture target (≥ 50%) for the first time; Runner squads stay a little strong
(57–59%) and the starting side on bravo is at 44.5%.
