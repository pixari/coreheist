# Simulation report: the TypeScript simulator (2026-12-18)

Change `simulator`. Rules v0.1, variant B, no modifier, 400 matches per run, seed 21, random squads
and decks. Run any line again with `pnpm sim --map <map> --a <bot> [--b <bot>]`.

## Summary

- The role bot reproduces Phase 0 within five points on both maps (table below), so the Python
  simulator is deleted.
- The stronger bot beats the role bot in 62% (alpha) and 64% (bravo) of decided matches.
- With the stronger bot on both sides, alpha passes every target but one: squads with a Runner win
  56.1%, a hair over the 56% ceiling. Bravo falls short on captures (44%, target ≥ 50%): matches there
  end by elimination more often. No rule changes in this change; this goes to the Phase 1 gate.
- A match takes about 35 ms, so 400 matches run in about 15 seconds. No engine optimisation needed.
- Bots send a rejected intent about once every six matches (an attack on a decoy that vanished, or a
  second Assault attack on a unit already down). No turn had to be ended for a bot.

## Phase 0 reproduced (role bot against role bot)

| Map | Captures (Python → TS) | Eliminations | Draws | Starting side wins |
| --- | --- | --- | --- | --- |
| alpha (m3) | 67% → 63.7% | 23% → 24.8% | 11% → 11.5% | 51% → 51.4% |
| bravo (m4) | 54% → 49.5% | 32% → 35.8% | 14% → 14.8% | 50% → 51.0% |

Without cards, variant A, the two simulators agree to the point on alpha (captures 48.7% → 48.0%,
downs per match 7.4 → 7.2, core pickups 3.45 → 3.47). The remaining gap with cards comes from cards
that the Python sketch played more loosely than the rules say: Shield lasted until hit, Throw ignored
what was in the way, Scan lasted through the enemy turn, decoys did nothing, Silence hid a carrier
from the alarm. The engine follows the specs.

One bot bug was found on the way: the bot chose its after-move card before moving, so a unit that
picked up the core never shielded or silenced itself on that turn. Fixing it moved captures from
52% to 64% on alpha.

## The stronger bot

On top of the role bot, each switchable (`--a strong-no-<feature>`):

- **guardPedestal**: the defender waits next to its own pedestal instead of at the base. Worth most
  of the gain (52% → 60% against the role bot on alpha).
- **escort**: units that do not carry go for the known enemy closest to their carrier, or walk two
  steps ahead of it.
- **focus**: attackers prefer an enemy that more allies can reach, and enemies close to going down.
- **caution**: the carrier's path avoids tiles next to known enemies.

An escort that only walked ahead of the carrier made the bot weaker (42%); it was replaced by the
version above.

### alpha, variant B, modifier none, strong vs role (400 matches)

| Metric | Value | Target | |
| --- | --- | --- | --- |
| Matches with a winner | 88.0% | ≥ 85% | ok |
| Wins by capture | 57.5% | ≥ 50% | ok |
| Wins by elimination | 30.5% |  |  |
| Draws | 12.0% |  |  |
| Starting side wins | 52.0% | 45–55% | ok |
| Squads with runner win | 55.9% | 44–56% | ok |
| Squads with scout win | 45.9% | 44–56% | ok |
| Squads with guard win | 49.8% | 44–56% | ok |
| Turns per player of captures, median | 9 | 8–12 | ok |
| Rejected intents per match | 0.09 | ≈ 0 |  |
| Time per match | 32.1 ms |  |  |
| Bot "strong" wins | 61.9% |  |  |
| Bot "role" wins | 38.1% |  |  |

### bravo, variant B, modifier none, strong vs role (400 matches)

| Metric | Value | Target | |
| --- | --- | --- | --- |
| Matches with a winner | 85.8% | ≥ 85% | ok |
| Wins by capture | 51.0% | ≥ 50% | ok |
| Wins by elimination | 34.8% |  |  |
| Draws | 14.2% |  |  |
| Starting side wins | 54.8% | 45–55% | ok |
| Squads with runner win | 55.4% | 44–56% | ok |
| Squads with scout win | 45.8% | 44–56% | ok |
| Squads with guard win | 51.8% | 44–56% | ok |
| Turns per player of captures, median | 9 | 8–12 | ok |
| Rejected intents per match | 0.18 | ≈ 0 |  |
| Time per match | 35.3 ms |  |  |
| Bot "role" wins | 36.4% |  |  |
| Bot "strong" wins | 63.6% |  |  |

## Health metrics, stronger bot on both sides

### alpha, variant B, modifier none, strong vs strong (400 matches)

| Metric | Value | Target | |
| --- | --- | --- | --- |
| Matches with a winner | 88.8% | ≥ 85% | ok |
| Wins by capture | 59.8% | ≥ 50% | ok |
| Wins by elimination | 29.0% |  |  |
| Draws | 11.3% |  |  |
| Starting side wins | 52.4% | 45–55% | ok |
| Squads with runner win | 56.1% | 44–56% | OUT |
| Squads with scout win | 44.1% | 44–56% | ok |
| Squads with guard win | 51.7% | 44–56% | ok |
| Turns per player of captures, median | 10 | 8–12 | ok |
| Rejected intents per match | 0.08 | ≈ 0 |  |
| Time per match | 33.0 ms |  |  |

### bravo, variant B, modifier none, strong vs strong (400 matches)

| Metric | Value | Target | |
| --- | --- | --- | --- |
| Matches with a winner | 86.3% | ≥ 85% | ok |
| Wins by capture | 44.3% | ≥ 50% | OUT |
| Wins by elimination | 42.0% |  |  |
| Draws | 13.8% |  |  |
| Starting side wins | 47.2% | 45–55% | ok |
| Squads with runner win | 53.4% | 44–56% | ok |
| Squads with scout win | 45.1% | 44–56% | ok |
| Squads with guard win | 51.1% | 44–56% | ok |
| Turns per player of captures, median | 11 | 8–12 | ok |
| Rejected intents per match | 0.17 | ≈ 0 |  |
| Time per match | 35.3 ms |  |  |

## Role bot on both sides

### alpha, variant B, modifier none, role vs role (400 matches)

| Metric | Value | Target | |
| --- | --- | --- | --- |
| Matches with a winner | 88.5% | ≥ 85% | ok |
| Wins by capture | 63.7% | ≥ 50% | ok |
| Wins by elimination | 24.8% |  |  |
| Draws | 11.5% |  |  |
| Starting side wins | 51.4% | 45–55% | ok |
| Squads with runner win | 53.5% | 44–56% | ok |
| Squads with scout win | 46.9% | 44–56% | ok |
| Squads with guard win | 50.7% | 44–56% | ok |
| Turns per player of captures, median | 9 | 8–12 | ok |
| Rejected intents per match | 0.15 | ≈ 0 |  |
| Time per match | 32.2 ms |  |  |

### bravo, variant B, modifier none, role vs role (400 matches)

| Metric | Value | Target | |
| --- | --- | --- | --- |
| Matches with a winner | 85.3% | ≥ 85% | ok |
| Wins by capture | 49.5% | ≥ 50% | OUT |
| Wins by elimination | 35.8% |  |  |
| Draws | 14.8% |  |  |
| Starting side wins | 51.0% | 45–55% | ok |
| Squads with runner win | 54.3% | 44–56% | ok |
| Squads with scout win | 46.0% | 44–56% | ok |
| Squads with guard win | 51.4% | 44–56% | ok |
| Turns per player of captures, median | 11 | 8–12 | ok |
| Rejected intents per match | 0.20 | ≈ 0 |  |
| Time per match | 36.6 ms |  |  |

