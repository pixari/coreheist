## Purpose

The fog of war: what each side can see, and what reaches each side.

## Requirements

### Requirement: Sight by distance and line
A unit SHALL see a tile when its step distance (orthogonal, ignoring terrain cost) is at most the unit's sight, and the straight segment between the two tile centres crosses no sight-blocking tile other than the two endpoints. Walls, barricades, and smoke SHALL block sight. A segment that only touches the corner of a blocking tile SHALL NOT be blocked.

#### Scenario: Behind a wall
- **WHEN** a wall stands on the straight line between a unit and a tile within its sight
- **THEN** the unit does not see that tile

#### Scenario: Grazing a corner
- **WHEN** the line between two tiles only touches the corner of a wall
- **THEN** the tile is seen

### Requirement: Sight is shared by the side
A side SHALL see every tile that any of its units sees, plus tiles revealed by its cards. An enemy unit on a seen tile SHALL be visible to the side, unless a card hides it.

#### Scenario: A teammate's sight
- **WHEN** one unit of a side sees an enemy
- **THEN** every unit of that side may target that enemy

### Requirement: Each side receives only its view
The rules SHALL expose `view(state, side)` and every player-facing output SHALL derive from it. A view SHALL contain the side's own units, cards, and deck size; the enemy entities on tiles the side sees; last known positions; the opponent's hand and deck sizes; the cores; and the side's events. It SHALL NOT contain an unseen enemy's position, class, or health, the opponent's cards, or a decoy's true nature.

#### Scenario: Unseen enemy
- **WHEN** an enemy unit stands outside the side's sight
- **THEN** the side's view holds no trace of that unit's position

#### Scenario: Decoy
- **WHEN** a side sees an enemy decoy
- **THEN** nothing in its view tells it apart from an enemy unit

### Requirement: Last known position
When an enemy leaves a side's sight, the side's view SHALL keep a marker on the tile where it was last seen, until the side sees that tile empty or sees that unit again.

#### Scenario: Losing sight
- **WHEN** an enemy steps out of sight
- **THEN** the side's view shows a last known marker where it was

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

### Requirement: Sight from high ground
A unit on high ground SHALL see 2 tiles farther than its class allows, and walls SHALL NOT block its sight. Smoke and barricades still block it.

#### Scenario: Lookout
- **WHEN** a Scout stands on high ground with a wall between it and an enemy 6 tiles away
- **THEN** its side sees the enemy

### Requirement: Seen on high ground
A unit on high ground SHALL be seen by any enemy unit whose sight range reaches it, walls notwithstanding.

#### Scenario: Exposed lookout
- **WHEN** an enemy Guard is 3 tiles from a unit on high ground, behind a wall
- **THEN** the Guard's side sees the unit on high ground
