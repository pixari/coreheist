## MODIFIED Requirements

### Requirement: Information cards
The catalog SHALL hold three information cards:

| Card | Effect |
| --- | --- |
| Scan | Choose any tile: the side sees the 5 × 5 area around it this turn |
| Decoy | A decoy on a free tile within 3 of an own unit looks like a unit to the enemy; it vanishes when an enemy unit moves next to it, or after two own turns. It cannot be placed next to an enemy the side sees |
| Silence | Until your next turn one unit is invisible except to adjacent enemies |

#### Scenario: Silence
- **WHEN** a silenced unit stands two tiles from an enemy that would see it
- **THEN** the enemy side does not see it

#### Scenario: Decoy next to a seen enemy
- **WHEN** a side plays Decoy on a tile next to an enemy it sees
- **THEN** the card is refused with `enemy_adjacent` and nothing changes

#### Scenario: Decoy next to a hidden enemy
- **WHEN** a side plays Decoy on a tile next to an enemy it does not see
- **THEN** the decoy is placed, nothing reveals the enemy, and the decoy vanishes when an enemy moves next to it
