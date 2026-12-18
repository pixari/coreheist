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
