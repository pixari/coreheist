# Generated maps (2026-12-19)

Change: `generateMap(seed)` builds a mirrored 17 × 11 map named `gen-<seed>`, accepted only when every
free tile is reachable and three disjoint routes lead to each pedestal. Which seeds enter play is
decided here.

## Method

Strong bot vs strong bot (`packages/sim`), rules as of PR 15.

1. **Screen**: seeds 1–304, 200 matches each (seed 11). Mean over all seeds: captures 45.7%,
   draws 12.2%, starting side 46.5%. 62 seeds passed a strict screen: captures ≥ 45%, draws ≤ 15%,
   starting side 46–54%, every class 44–56%.
2. **Check**: those 62 again with 800 fresh matches each (seed 97). Kept: captures ≥ 45%, draws < 20%,
   starting side 45–55%, every class 44–56%. **42 seeds kept**, 20 dropped (most for captures under
   45% or the starting side at 41–44%).

The 45–55% starting-side band and the 20% draw cap are the map requirement in `openspec/specs/maps`;
captures ≥ 45% is stricter than the hand-made bravo (40.7%).

## Pool (800 matches each)

Pool mean: captures 51.7%, draws 10.6%, starting side 49.4%; median capture turn 9–12 on every map.
For comparison, alpha: captures 61.5%, draws 12.8%, starting side 53.7%; bravo: 40.7%, 19.4%, 44.3%.

| Map | Captures | Draws | Starting side | Runner | Scout | Guardian | Capture turn (median) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| gen-23 | 58.1% | 17.5% | 53.5% | 54.6% | 48.8% | 46.7% | 9 |
| gen-26 | 46.9% | 14.0% | 46.1% | 51.9% | 50.0% | 46.9% | 11 |
| gen-39 | 57.1% | 10.0% | 51.8% | 51.2% | 50.1% | 47.5% | 11 |
| gen-40 | 54.8% | 11.3% | 52.3% | 53.9% | 50.0% | 46.2% | 10 |
| gen-42 | 52.9% | 8.5% | 51.4% | 51.0% | 51.9% | 46.7% | 11 |
| gen-47 | 47.9% | 12.0% | 48.0% | 53.4% | 50.0% | 47.8% | 10 |
| gen-54 | 61.3% | 9.6% | 49.7% | 52.8% | 50.7% | 47.2% | 10 |
| gen-59 | 56.1% | 11.9% | 51.1% | 53.1% | 49.4% | 46.4% | 11 |
| gen-65 | 57.0% | 8.1% | 52.0% | 53.3% | 50.8% | 46.7% | 11 |
| gen-83 | 55.5% | 9.3% | 47.0% | 51.5% | 51.8% | 47.8% | 11 |
| gen-85 | 49.0% | 7.8% | 51.4% | 50.2% | 52.4% | 47.7% | 11 |
| gen-87 | 59.6% | 13.4% | 48.6% | 54.3% | 47.8% | 46.3% | 11 |
| gen-95 | 47.6% | 14.9% | 51.0% | 48.9% | 52.8% | 48.4% | 12 |
| gen-96 | 48.6% | 9.3% | 46.1% | 49.1% | 53.6% | 47.3% | 11 |
| gen-99 | 56.4% | 11.8% | 49.2% | 54.2% | 49.7% | 47.5% | 11 |
| gen-111 | 60.9% | 10.6% | 52.4% | 51.8% | 49.5% | 47.3% | 10 |
| gen-116 | 53.8% | 11.4% | 47.2% | 53.4% | 49.4% | 46.5% | 10 |
| gen-127 | 46.0% | 10.0% | 47.9% | 49.3% | 53.6% | 48.0% | 12 |
| gen-128 | 47.9% | 7.2% | 48.5% | 48.8% | 54.4% | 47.9% | 11 |
| gen-141 | 55.5% | 8.8% | 47.9% | 51.3% | 51.0% | 46.4% | 11 |
| gen-145 | 45.4% | 8.4% | 48.7% | 50.0% | 52.8% | 46.9% | 11 |
| gen-150 | 49.5% | 7.4% | 50.1% | 50.6% | 52.9% | 47.8% | 10 |
| gen-179 | 49.8% | 7.6% | 48.6% | 51.5% | 53.6% | 46.4% | 11 |
| gen-199 | 51.2% | 11.8% | 47.2% | 54.0% | 48.5% | 47.5% | 11 |
| gen-205 | 51.4% | 8.4% | 47.5% | 52.9% | 51.1% | 47.6% | 10 |
| gen-209 | 46.0% | 7.4% | 54.0% | 49.9% | 53.5% | 47.5% | 11 |
| gen-214 | 48.8% | 7.6% | 45.1% | 49.3% | 53.2% | 47.9% | 11.5 |
| gen-216 | 47.3% | 11.4% | 45.8% | 50.7% | 53.0% | 47.9% | 12 |
| gen-220 | 54.6% | 10.1% | 50.2% | 51.3% | 51.9% | 48.2% | 11 |
| gen-229 | 52.6% | 15.4% | 54.8% | 52.5% | 50.7% | 47.4% | 10 |
| gen-230 | 55.4% | 10.9% | 53.0% | 52.0% | 51.9% | 47.4% | 11 |
| gen-240 | 52.4% | 13.8% | 51.9% | 52.9% | 49.3% | 46.8% | 11 |
| gen-253 | 46.3% | 15.6% | 48.4% | 50.3% | 51.3% | 49.3% | 10 |
| gen-271 | 47.6% | 9.1% | 45.1% | 52.2% | 51.8% | 46.3% | 10 |
| gen-273 | 48.6% | 14.2% | 50.9% | 52.2% | 50.3% | 47.3% | 11 |
| gen-277 | 46.1% | 8.1% | 52.8% | 50.0% | 51.8% | 47.8% | 10 |
| gen-285 | 52.9% | 9.4% | 49.8% | 52.8% | 51.0% | 47.8% | 11 |
| gen-288 | 49.6% | 7.8% | 49.2% | 50.4% | 51.8% | 47.5% | 11 |
| gen-295 | 55.5% | 11.8% | 45.5% | 52.6% | 51.3% | 46.7% | 11 |
| gen-297 | 48.9% | 14.0% | 47.8% | 49.9% | 51.7% | 47.9% | 11 |
| gen-298 | 54.8% | 8.6% | 47.3% | 54.2% | 51.3% | 45.7% | 10 |
| gen-301 | 45.9% | 7.4% | 47.8% | 50.4% | 53.8% | 46.7% | 11 |

## Reading

- Generated maps are, on average, fairer than the hand-made ones: the starting side is near 50% and
  draws are lower than on bravo.
- The Guardian sits at 46–49% on every map, as on alpha and bravo: a class question, not a map one.
- The bot does not know a map in advance, and neither does a person on a new map, which is the point.
  A stronger bot means simulating the pool again (maps requirement).
