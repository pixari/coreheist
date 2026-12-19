## ADDED Requirements

### Requirement: The Guardian shoves
Instead of attacking, a Guardian MAY push an adjacent enemy one tile straight away from itself. The tile SHALL be inside the board, free of units and decoys, and neither a wall, a barricade nor high ground. A shoved carrier SHALL drop the core on the tile it was pushed from. A shove uses the Guardian's action.

#### Scenario: Stopping a carrier
- **WHEN** a Guardian shoves the enemy carrier
- **THEN** the core lies on the tile where the carrier stood, and the carrier stands one tile farther away

#### Scenario: Against a wall
- **WHEN** the tile behind the enemy is taken
- **THEN** the shove is rejected

### Requirement: The Scout marks
Once per turn, without using its action, a Scout MAY mark an enemy it sees itself. Until the end of that turn, every attack of the Scout's side on the marked enemy SHALL count as a surprise.

#### Scenario: Calling the target
- **WHEN** a Scout marks an enemy Runner and then an allied Guardian, already seen by the enemy, attacks it
- **THEN** the attack deals the Guardian's damage plus the surprise bonus
