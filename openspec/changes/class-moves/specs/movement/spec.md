## ADDED Requirements

### Requirement: The Runner slips past enemies
A Runner that does not carry the core SHALL be able to move through tiles held by enemy units, paying one extra step for each, and SHALL NOT end a move on one. Other classes, and a carrying Runner, are stopped by enemies as before.

#### Scenario: Through the line
- **WHEN** a Runner moves along a row through a tile held by an enemy Guardian
- **THEN** it ends its move on the far side of the Guardian

#### Scenario: Not for others
- **WHEN** a Scout tries the same move
- **THEN** the tile beyond the Guardian is not reachable through it
