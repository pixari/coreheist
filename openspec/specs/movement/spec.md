## Purpose

How units move on the grid: steps, terrain costs, blocking, and the carrier's slower pace.

## Requirements

### Requirement: Orthogonal steps with terrain costs
A unit SHALL move in orthogonal steps up to its move budget. An open tile SHALL cost 1, a slow tile 2, a lane tile (Lane modifier) 0.5. A wall SHALL NOT be entered. The rules SHALL choose the cheapest path to the destination.

#### Scenario: Slow tile
- **WHEN** a unit with move 3 tries to cross two slow tiles
- **THEN** the move is rejected, since it costs 4

#### Scenario: Diagonal
- **WHEN** a unit tries to reach a diagonal neighbour in one step
- **THEN** the path goes through an orthogonal neighbour and costs at least 2

### Requirement: Units block
A unit SHALL NOT enter a tile holding an enemy unit. It SHALL pass through tiles holding allied units but SHALL NOT end its move on one. An enemy the side cannot see SHALL still block: the move SHALL stop on the last tile before it, and the side SHALL then see that enemy.

#### Scenario: Through an ally
- **WHEN** a path crosses a tile holding an ally
- **THEN** the unit passes through it

#### Scenario: Hidden blocker
- **WHEN** a path crosses a tile holding an enemy the side cannot see
- **THEN** the unit stops on the tile before it and the enemy becomes visible to the side

### Requirement: The carrier is slower
A unit carrying the enemy core SHALL have its move reduced by 1, to at least 1, except the Runner.

#### Scenario: Scout carrying
- **WHEN** a Scout carries the enemy core
- **THEN** its move budget is 2

#### Scenario: Runner carrying
- **WHEN** a Runner carries the enemy core
- **THEN** its move budget is 4

### Requirement: High ground
Entering a high-ground tile SHALL cost as much as entering slow ground. High ground is otherwise walkable like open ground.

#### Scenario: Climbing
- **WHEN** a Scout (move 3) climbs onto high ground next to it
- **THEN** it has spent two of its three steps

### Requirement: Leap
A unit that starts its activation on high ground and has not moved in it MAY leap instead of moving: it lands on a free tile that is not high ground, not a wall, and at most 2 steps away, whatever lies in between. After a leap the unit SHALL NOT move again in that activation, and its next attack in that activation SHALL count as a surprise.

#### Scenario: Ambush from above
- **WHEN** a Guard on high ground leaps two tiles down next to an enemy Runner and attacks it
- **THEN** the attack deals the Guard's damage plus the surprise bonus

#### Scenario: Leap after moving
- **WHEN** a unit moved onto high ground in this activation and tries to leap
- **THEN** the leap is rejected

### Requirement: The Runner slips past enemies
A Runner that does not carry the core SHALL be able to move through tiles held by enemy units, paying one extra step for each, and SHALL NOT end a move on one. Other classes, and a carrying Runner, are stopped by enemies as before.

#### Scenario: Through the line
- **WHEN** a Runner moves along a row through a tile held by an enemy Guardian
- **THEN** it ends its move on the far side of the Guardian

#### Scenario: Not for others
- **WHEN** a Scout tries the same move
- **THEN** the tile beyond the Guardian is not reachable through it
