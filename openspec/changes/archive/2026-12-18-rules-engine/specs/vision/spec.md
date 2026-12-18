## MODIFIED Requirements

### Requirement: Each side receives only its view
The rules SHALL expose `view(state, side)` and every player-facing output SHALL derive from it. A view SHALL contain the side's own units, cards, and deck size; the enemy entities on tiles the side sees; last known positions; the opponent's hand and deck sizes; the cores; and the side's events. It SHALL NOT contain an unseen enemy's position, class, or health, the opponent's cards, or a decoy's true nature.

#### Scenario: Unseen enemy
- **WHEN** an enemy unit stands outside the side's sight
- **THEN** the side's view holds no trace of that unit's position

#### Scenario: Decoy
- **WHEN** a side sees an enemy decoy
- **THEN** nothing in its view tells it apart from an enemy unit

## ADDED Requirements

### Requirement: Decoys look like units
A decoy SHALL look, in the enemy's view, like an enemy unit of the class its owner chose when placing it, at that class's full health, with an id drawn like any unit's.

#### Scenario: Decoy as a Scout
- **WHEN** a side sees an enemy decoy placed as a Scout
- **THEN** its view shows it exactly like an enemy Scout at full health

### Requirement: Cores on the ground are public
A core lying on the ground SHALL be visible to both sides wherever it lies. A carried core SHALL be visible only with its carrier.

#### Scenario: Dropped core
- **WHEN** a core lies on the ground outside a side's sight
- **THEN** the side's view still shows where it lies
