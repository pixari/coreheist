## Purpose

The maps: shape, fairness, modifiers, and how a map enters play.

## Requirements

### Requirement: Mirrored 17 × 11 maps
A map SHALL be 17 × 11 tiles and identical for both sides under a 180-degree rotation. Each base SHALL be three tiles in the column next to a short edge, centred on the middle row. About a fifth of the tiles SHALL be walls and about a tenth slow ground.

#### Scenario: Mirror check
- **WHEN** a map is loaded
- **THEN** every tile equals its 180-degree counterpart, or the map is rejected

### Requirement: Three routes
Between each base and the enemy pedestal there SHALL be at least three paths that share no tile.

#### Scenario: Two corridors only
- **WHEN** a generated map has only two disjoint paths to the enemy pedestal
- **THEN** it is rejected

### Requirement: Simulation before play
A map SHALL enter play only after at least 400 simulated bot matches on it show fewer than 20% draws and the starting side winning 45–55%.

#### Scenario: Too many draws
- **WHEN** a map's simulation shows 31% draws
- **THEN** the map stays out of play

### Requirement: Modifiers
A match SHALL use at most one modifier: Thick fog (every unit's sight −1, at least 1) or Lane (a row through the middle costs 0.5 per tile).

#### Scenario: Thick fog
- **WHEN** a match uses Thick fog
- **THEN** a Scout sees 4 tiles
