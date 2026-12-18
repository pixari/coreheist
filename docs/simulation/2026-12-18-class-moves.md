# Simulation report: class moves (2026-12-18)

Change `class-moves`. Rules after #9 plus the class moves, variant B, strong bot on both sides, random
squads and decks, 2000 matches per row (seeds 11–14). "Before" is main after #9.

## Summary

- Every class is now inside 44–56% on both maps (before: Runner 58.7% on alpha and 57.0% on bravo,
  Scout 43.9% on alpha).
- Alpha stays healthy: starting side 53.7%, captures 61.5%, draws 12.9%.
- Bravo pays for it: captures fall from 57.8% to 40.8% and eliminations rise from 26.2% to 39.6%.
  Better defence (shove, focus fire with marks) helps the defender more on bravo's short middle. This
  is the main open point for the owner's play test.
- One opening number changed: the starting side now activates two units on its first turn (was one).
  With the new moves the second side won about 60% of decided matches; with two units it is back in range.

## Tuning on the way (bravo unless noted)

| Rules | Captures | Elim. | Starting side | Runner | Scout | Guard |
| --- | --- | --- | --- | --- | --- | --- |
| Slip free, mark uses the action | 57.9% | 23.5% | 42.9% | 62.8% | 42.9% | 44.6% |
| Carrier cannot slip | 55.6% | 24.9% | 42.3% | 63.0% | 42.9% | 44.3% |
| + slip costs 1 extra step, mark is free | 40.4% | 41.1% | 40.5% | 54.2% | 49.3% | 46.7% |
| Mark takes the Scout's move (dropped) | 59.3% | 18.4% | 40.8% | 61.6% | 39.7% | 51.5% |
| **+ two units on the first turn (chosen)** | **40.8%** | **39.6%** | **44.5%** | **54.7%** | **49.3%** | **46.3%** |

Both the shove alone and the mark alone push bravo's starting side to about 40%.

## Before and after

| Map | | Captures | Elim. | Draws | Starting side | Spread | Runner | Scout | Guard |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| alpha | before | 67.2% | 17.8% | 15.0% | 46.1% | 31.9% | 58.7% | 43.9% | 46.6% |
| alpha | after | 61.5% | 25.6% | 12.9% | 53.7% | 32.1% | 55.8% | 47.9% | 45.0% |
| bravo | before | 57.8% | 26.2% | 16.1% | 44.5% | 34.3% | 57.0% | 45.7% | 47.1% |
| bravo | after | 40.8% | 39.6% | 19.5% | 44.5% | 34.8% | 54.7% | 49.3% | 46.3% |

## How the bot plays them

- Runner: its move search simply allows slipping (with the extra cost); a carrier never slips.
- Guardian: shoves a carrier it cannot down with one hit, or a raider next to the own pedestal if the
  push sends it farther away.
- Scout: acts before the other attackers; marks the enemy it sees that an ally can reach (carriers,
  then the most hurt), then moves and attacks as usual.
