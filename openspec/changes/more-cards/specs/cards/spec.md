## ADDED Requirements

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
