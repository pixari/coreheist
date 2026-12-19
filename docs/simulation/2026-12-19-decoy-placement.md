# Decoy placement (2026-12-19)

Change: a decoy is refused next to an enemy the side sees, and no longer vanishes when placed next to a
hidden enemy (it vanishes when an enemy moves next to it). The strong bot skips the refused tiles.

Strong bot vs strong bot, 4 × 500 matches per map, seeds 11–14.

| Map | | Captures | Eliminations | Draws | Starting side | Runner | Scout | Guardian |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| alpha | before | 61.5% | 25.6% | 12.9% | 53.7% | 55.8% | 47.9% | 45.0% |
| alpha | after | 61.5% | 25.6% | 12.8% | 53.7% | 55.8% | 47.8% | 45.2% |
| bravo | before | 40.8% | 39.6% | 19.5% | 44.5% | 54.7% | 49.3% | 46.3% |
| bravo | after | 40.7% | 39.9% | 19.4% | 44.3% | 54.7% | 49.2% | 46.3% |

No measurable change: the bot rarely played a decoy next to an enemy. The fix is for people, who did.
