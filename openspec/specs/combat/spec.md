## Purpose

Fights: deterministic damage, surprise, downs, and returns.

## Requirements

### Requirement: Fixed damage
An attack SHALL target a visible enemy on an orthogonally adjacent tile and SHALL remove health equal to the attacker's damage plus its bonuses. There SHALL be no dice.

#### Scenario: Adjacent attack
- **WHEN** a Runner attacks an adjacent enemy Scout
- **THEN** the Scout loses 1 health

#### Scenario: Diagonal target
- **WHEN** a unit attacks an enemy on a diagonal tile
- **THEN** the attack is rejected

### Requirement: Surprise
An attack SHALL deal 1 extra damage when, at the start of the attacker's turn, the attacking unit was not visible to the target's side.

#### Scenario: From the fog
- **WHEN** a unit unseen at the start of its turn moves next to an enemy and attacks
- **THEN** the attack deals its damage plus 1

#### Scenario: In plain sight
- **WHEN** the attacker was visible to the enemy side at the start of its turn
- **THEN** the attack deals its damage only

### Requirement: Down and return
A unit at 0 health or less SHALL be downed: it SHALL drop what it carries on its tile and leave the board. It SHALL skip its side's next turn and return at the start of the turn after, on a free tile of its base, at full health. If no base tile is free it SHALL return at the first turn start when one is.

#### Scenario: Return timing
- **WHEN** a unit is downed during the enemy's turn 5
- **THEN** it is absent in its side's turn 6 and returns at the start of its side's turn 7

#### Scenario: Dropping the core
- **WHEN** a carrier is downed
- **THEN** the core lies on the tile where it fell
