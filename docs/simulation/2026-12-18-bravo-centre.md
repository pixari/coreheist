# Simulation report: bravo centre walls (2026-12-18)

Change `rebalance-bravo`. Rules v0.1, variant B, no modifier, strong bot on both sides, random squads
and decks, 2000 matches per row (seeds 11–14, 500 each). Run again with
`pnpm sim --map bravo --n 500 --seed 11 --a strong`.

## Summary

- Before: the starting side won 41.8% of decided matches on bravo (target 45–55%).
- After two wall tiles in the middle column, it wins 46.5%. Eliminations drop from 44.9% to 40.1% and
  captures rise from 41.7% to 44.1%.
- Captures stay under the 50% target on bravo. That number goes to the Phase 1 gate together with the
  owner's notes; no rule number changed.
- Alpha is untouched (starting side 47.7%, captures 55%, Runner squads 55.7% in the earlier 2000-match run).

## The edit

```
 row 4  .A..#...~...~..B.   →   .A..#...#...~..B.
 row 6  .A..~...~...#..B.   →   .A..~...#...#..B.
```

The two tiles were slow ground and become walls. The map stays mirrored under a 180-degree rotation and
keeps four tile-disjoint routes from each base to the enemy pedestal (checked with a max-flow count).

## Before and after (bravo)

| | Captures | Eliminations | Draws | Starting side wins | Runner | Scout | Guard | Median turns of captures |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Target | ≥ 50% | | < 20% | 45–55% | 44–56% | 44–56% | 44–56% | 8–12 |
| Before | 41.7% | 44.9% | 13.5% | **41.8%** | 53.7% | 46.0% | 52.1% | 11 |
| After | 44.1% | 40.1% | 15.8% | 46.5% | 53.3% | 45.7% | 51.9% | 11 |

## What else was tried (1000 matches each, seeds 1–2)

| Try | Captures | Draws | Starting side wins | Kept? |
| --- | --- | --- | --- | --- |
| Second side gets no extra card | 42.1% | 12.6% | 38.3% | no: no effect |
| Wall on the centre tile (8,5) only | 35.2% | 21.7% | 41.2% | no: more draws, no fix |
| Centre walls (this change) | 44.6% | 16.0% | 46.1% | **yes** |
| Centre walls + slow (9,4)/(7,6) | 44.7% | 17.8% | 41.0% | no |
| Centre walls + open (5,5)/(11,5) | 43.8% | 18.0% | 45.0% | no: fewer captures |
| Centre walls + open (3,7)/(13,3) | 44.2% | 15.0% | 43.6% | no |
| Point of no return at turn 11 (rule) | 42.2% | 26.7% | 38.9% | no: more draws |
| Point of no return at turn 12 (rule) | 43.1% | 36.9% | 39.8% | no: more draws |

Note: the strong bot applies the first-turn limit (one unit) on its own, so a rule test of "two units
on the first turn" needs the bot changed too. It was not part of this change.
