## Purpose

The special cards: what each does. "Until your next turn" means until the start of the owner's next turn.

## Requirements

### Requirement: Movement cards
The catalog SHALL hold three movement cards:

| Card | Effect |
| --- | --- |
| Sprint | One unit has +2 move this turn |
| Throw | The carrier throws the core in a straight line to an ally up to 3 tiles away, with no unit or wall between |
| Quick return | One downed unit returns at once on a free base tile |

#### Scenario: Sprint
- **WHEN** a Scout gets Sprint
- **THEN** its move budget this turn is 5

### Requirement: Information cards
The catalog SHALL hold three information cards:

| Card | Effect |
| --- | --- |
| Scan | Choose any tile: the side sees the 5 × 5 area around it this turn |
| Decoy | A decoy on a free tile within 3 of an own unit looks like a unit to the enemy; it vanishes when an enemy unit is adjacent, or after two own turns |
| Silence | Until your next turn one unit is invisible except to adjacent enemies |

#### Scenario: Silence
- **WHEN** a silenced unit stands two tiles from an enemy that would see it
- **THEN** the enemy side does not see it

### Requirement: Terrain cards
The catalog SHALL hold two terrain cards:

| Card | Effect |
| --- | --- |
| Smoke | A 3 × 3 area centred within 4 tiles of an own unit blocks sight until your next turn |
| Barricade | A free tile adjacent to an own unit becomes a wall until your next turn |

#### Scenario: Barricade
- **WHEN** a Barricade stands on a tile
- **THEN** no unit enters it and no unit sees through it until the owner's next turn

### Requirement: Combat cards
The catalog SHALL hold four combat cards:

| Card | Effect |
| --- | --- |
| Aim | The next attack of one unit this turn deals +1 |
| Assault | One unit may attack twice this turn |
| Shield | One unit ignores the first damage it takes until your next turn |
| Medkit | One unit regains 2 health, up to its maximum |

#### Scenario: Shield
- **WHEN** a shielded unit is attacked for 2
- **THEN** it loses no health and the shield is gone

#### Scenario: Throw blocked
- **WHEN** a wall stands between the carrier and the ally
- **THEN** Throw is rejected and stays in hand

### Requirement: Playing a card
A played card SHALL leave the hand. A card whose targets are not valid from the side's view SHALL be rejected and stay in hand. Cards played SHALL be public to both sides; their targets SHALL be public only where the opponent could see them.

#### Scenario: Visible play
- **WHEN** a side plays Medkit on a unit the opponent cannot see
- **THEN** the opponent learns that Medkit was played and not on which unit
