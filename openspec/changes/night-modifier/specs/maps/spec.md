## MODIFIED Requirements

### Requirement: Modifiers
A match SHALL use at most one modifier: Thick fog (every unit's sight −1, at least 1), Lane (a row through the middle costs 0.5 per tile) or Night. At Night every unit's sight SHALL be 1 less (at least 1), and a unit that attacks SHALL be seen by the enemy, wherever it is, until the start of its own next turn.

#### Scenario: Thick fog
- **WHEN** a match uses Thick fog
- **THEN** a Scout sees 4 tiles

#### Scenario: Muzzle flash at night
- **WHEN** at Night a Runner attacks and the enemy has no unit that can see it
- **THEN** the enemy still sees the Runner, where it stands, through the enemy's whole next turn

#### Scenario: Daylight attack
- **WHEN** a match without Night has a Runner attack and the enemy has no unit that can see it
- **THEN** the enemy does not see the Runner
