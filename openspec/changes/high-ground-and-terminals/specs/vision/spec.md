## ADDED Requirements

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
