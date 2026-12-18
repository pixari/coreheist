## MODIFIED Requirements

### Requirement: An activation is a move then one action
An activation SHALL be a move, possibly split into several steps within the unit's move budget, followed by at most one action: Attack or Pass the core. Selecting another unit SHALL end the current unit's activation. Taking an action SHALL end the activation, except a second attack granted by Assault.

#### Scenario: Move after acting
- **WHEN** a unit has attacked and then a move is submitted for it
- **THEN** the move is rejected

#### Scenario: Switching units
- **WHEN** a unit has moved and the player activates another unit
- **THEN** the first unit's activation ends without an action

#### Scenario: Split move
- **WHEN** a unit with move 4 moves 2 tiles and then 2 more
- **THEN** both moves are accepted and a third is rejected
