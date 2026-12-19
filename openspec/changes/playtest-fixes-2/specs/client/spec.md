## ADDED Requirements

### Requirement: Moves follow their path
When a unit moves, the board SHALL animate it along the tiles of its path, not in a straight line, and SHALL show climbing onto or off high ground.

#### Scenario: Around a wall
- **WHEN** a unit walks around a wall to a crate
- **THEN** it is drawn going around the wall and stepping up, never through the wall
