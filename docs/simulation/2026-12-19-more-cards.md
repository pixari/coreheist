# More cards: Mine, Hook, Swap (2026-12-19)

Change: three new cards (Mine, Hook, Swap; the catalog grows from 12 to 15) and the strong bot plays
them. The bot also stops trying to mark an enemy its Scout cannot see (a bug that cost a rejected
intent now and then). "Before" is main with the same bot fix, so the comparison shows the cards only.

Strong bot vs strong bot, 400 matches per map (seed 11), on alpha, bravo and 11 pool maps (every
fourth). Random decks of 8 from the catalog, at most 2 copies, so a new card is in about a third of
the decks.

| Maps | | Captures | Eliminations | Draws | Starting side | Runner | Scout | Guardian |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| alpha | before | 55.5% | 31.0% | 13.5% | 48.3% | 54.6% | 50.1% | 45.2% |
| bravo | before | 39.0% | 45.0% | 16.0% | 43.5% | 53.6% | 52.0% | 45.8% |
| pool (11 maps) | before | 49.9% | 41.0% | 9.2% | 50.1% | 50.5% | 52.9% | 46.3% |
| alpha | after | 55.5% | 31.0% | 13.5% | 49.1% | 52.1% | 49.6% | 47.5% |
| bravo | after | 37.5% | 49.3% | 13.3% | 46.4% | 52.2% | 52.9% | 45.7% |
| pool (11 maps) | after | 45.5% | 45.1% | 9.4% | 47.5% | 50.5% | 53.0% | 47.0% |

## Each card: win rate of a deck that holds it (decided matches)

| Card | Before | After |
| --- | --- | --- |
| medkit | 52.5% | 54.1% |
| shield | 50.9% | 52.3% |
| assault | 50.6% | 51.8% |
| sprint | 51.2% | 51.7% |
| aim | 51.4% | 50.9% |
| swap | – | 50.6% |
| quickReturn | 51.1% | 50.2% |
| silence | 49.6% | 49.7% |
| hook | – | 49.5% |
| mine | – | 49.5% |
| smoke | 49.8% | 48.9% |
| barricade | 48.2% | 48.9% |
| throw | 49.3% | 48.2% |
| decoy | 49.3% | 47.7% |
| scan | 48.9% | 47.6% |

## Reading

- No card dominates: every card sits between 47.6% and 54.1%. Medkit stays on top, as before.
- The game gets a little more defensive: on the pool, captures drop 4.4 points (49.9% → 45.5%) and
  eliminations rise. Mine and Hook are answers to the rush, which is what they were for; captures
  stay inside the map filter (≥ 45% on average) but are worth watching.
- The starting side drops slightly on the pool (50.1% → 47.5%), inside 45–55%. Draws do not change.
- Limit: the bot uses the new cards in simple, fixed ways (hook a carrier, swap a unit about to fall,
  mine next to its own pedestal). People will find better uses, which is the owner's test.
