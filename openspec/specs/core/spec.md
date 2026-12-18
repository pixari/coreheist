## Purpose

The objective: each side's core, taking it, carrying it, recovering it, capturing it.

## Requirements

### Requirement: Each side has a core on a pedestal
Each side's core SHALL start on its pedestal, on the middle row, 6 tiles in from its own short edge (5 tiles past its base).

#### Scenario: Placement
- **WHEN** a match starts on a 17 × 11 map for the side whose base is in column 1 (columns counted from 0)
- **THEN** that side's pedestal is at column 6, row 5

### Requirement: Taking the enemy core
A unit that enters the tile holding the enemy core (on its pedestal or on the ground) SHALL take it at once, without spending its action, and continue its move. Both sides SHALL be told that the core was taken, but not where the carrier is.

#### Scenario: Taking on the way
- **WHEN** a unit's path crosses the enemy pedestal
- **THEN** the unit carries the core from that step on

#### Scenario: Public alarm
- **WHEN** a side takes the enemy core outside the enemy's sight
- **THEN** the enemy's view says its core was taken and shows no position

### Requirement: Recovering one's own core
When a unit enters the tile where its own side's core lies on the ground, the core SHALL return to its pedestal at once.

#### Scenario: Recovery
- **WHEN** a unit steps on its own dropped core
- **THEN** the core is back on its pedestal

### Requirement: Passing the core
A carrier SHALL be able to pass the core to an orthogonally adjacent ally as its action.

#### Scenario: Pass
- **WHEN** a carrier passes the core to an adjacent ally
- **THEN** the ally carries it and the passer's activation ends

### Requirement: Capture
A side SHALL win at once when one of its units carrying the enemy core enters a tile of its own base.

#### Scenario: Home
- **WHEN** a carrier steps onto its base
- **THEN** the match ends and its side wins by capture
