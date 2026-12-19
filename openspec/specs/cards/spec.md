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

### Requirement: Mine
The catalog SHALL hold Mine: a hidden mine on a free tile within 2 of an own unit, never on a base, a pedestal or a core. The first enemy unit that steps or leaps onto it SHALL stop there for the turn and take 1 damage (a shield absorbs it). The mine SHALL last until it goes off or for three own turns. Only its owner SHALL see it; the enemy learns that a Mine was played, never where.

#### Scenario: Mine stops a runner
- **WHEN** an enemy Runner's move passes over a hidden Mine
- **THEN** the Runner stops on the Mine's tile, takes 1 damage, and the Mine is gone

### Requirement: Hook
The catalog SHALL hold Hook: an own unit pulls an enemy it sees, 2 or 3 tiles away in a straight line with nothing in between, to the tile next to itself. A pulled carrier SHALL drop the core where it stood.

#### Scenario: Hook a carrier
- **WHEN** a Guardian hooks an enemy carrier 3 tiles away in the same row
- **THEN** the carrier stands next to the Guardian and the core lies on the tile it left

### Requirement: Swap
The catalog SHALL hold Swap: two own units within 5 tiles of each other trade places. A carrier SHALL take the core along, but SHALL NOT land on a base tile through a Swap.

#### Scenario: Carrier swaps forward
- **WHEN** a carrier swaps with an ally 4 tiles closer to home, not on a base
- **THEN** the carrier stands where the ally stood, still carrying the core

#### Scenario: Swap onto the base
- **WHEN** a carrier would swap with an ally standing on its base
- **THEN** the card is refused
