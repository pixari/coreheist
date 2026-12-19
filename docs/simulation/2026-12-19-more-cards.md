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
| alpha | first draft | 55.5% | 31.0% | 13.5% | 49.1% | 52.1% | 49.6% | 47.5% |
| alpha | after | 61.5% | 26.3% | 12.3% | 50.1% | 52.4% | 49.9% | 47.3% |
| bravo | before | 39.0% | 45.0% | 16.0% | 43.5% | 53.6% | 52.0% | 45.8% |
| bravo | first draft | 37.5% | 49.3% | 13.3% | 46.4% | 52.2% | 52.9% | 45.7% |
| bravo | after | 44.3% | 42.8% | 13.0% | 47.1% | 52.3% | 52.0% | 45.7% |
| pool (11 maps) | before | 49.9% | 41.0% | 9.2% | 50.1% | 50.5% | 52.9% | 46.3% |
| pool (11 maps) | first draft | 45.5% | 45.1% | 9.4% | 47.5% | 50.5% | 53.0% | 47.0% |
| pool (11 maps) | after | 51.5% | 40.2% | 8.2% | 47.7% | 50.6% | 52.7% | 47.2% |

## First draft: captures fell

In the first draft Swap refused a carrier. Captures on the pool fell from 49.9% to 45.5%. The owner
asked that captures must not drop.

Where the drop came from: the same matches with the bot never playing one of the new cards (it still
holds it) gave pool captures of 46.7% without Mine, 45.7% without Hook and 45.2% without Swap. No
single card did it: the new cards took deck slots from the cards that carry the core home (Sprint,
Throw, Silence), and none of them helped the attacker.

Fix: **Swap carries the core**. A carrier may swap with an ally up to 5 tiles away, taking the core
along, but never straight onto a base tile. The bot's carrier swaps with an ally at least 3 steps
closer to home. With that, captures are higher than before on every map group.

## Each card: win rate of a deck that holds it (decided matches, after)

| Card | Before | After |
| --- | --- | --- |
| medkit | 52.5% | 54.3% |
| swap | – | 53.5% |
| assault | 50.6% | 52.2% |
| shield | 50.9% | 51.5% |
| sprint | 51.2% | 51.1% |
| aim | 51.4% | 50.7% |
| quickReturn | 51.1% | 50.4% |
| hook | – | 49.5% |
| silence | 49.6% | 49.3% |
| mine | – | 49.0% |
| smoke | 49.8% | 48.7% |
| barricade | 48.2% | 48.7% |
| throw | 49.3% | 47.9% |
| decoy | 49.3% | 47.8% |
| scan | 48.9% | 47.3% |

## Reading

- Captures go up: pool 49.9% → 51.5%, alpha 55.5% → 61.5%, bravo 39.0% → 44.3% (bravo, the weak map,
  gains most). Draws go down a little.
- No card dominates: every card sits between 47.3% and 54.3%. Swap is the second strongest (53.5%),
  after Medkit, as before.
- The starting side stays inside 45–55% on the pool (47.7%); on bravo it improves (43.5% → 47.1%).
- Limit: the bot uses the new cards in simple, fixed ways (hook a carrier, swap the carrier forward or
  a unit about to fall, mine next to its own pedestal). People will find better uses, which is the
  owner's test.
