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
A map SHALL enter play only after at least 400 simulated bot matches on it, played by the strongest bot on both sides, show fewer than 20% draws and the starting side winning 45–55%. When a stronger bot arrives, every map in play SHALL be simulated again, and a map that fails SHALL be changed or taken out of play.

#### Scenario: Too many draws
- **WHEN** a map's simulation shows 31% draws
- **THEN** the map stays out of play

#### Scenario: A stronger bot finds a bias
- **WHEN** a map that passed with the earlier bot shows the starting side winning 42% with the stronger bot
- **THEN** the map is changed and simulated again before the next release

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

### Requirement: High ground and terminals on maps
A map MAY mark tiles as high ground (`^`) or terminals (`T`). Both SHALL respect the mirror rule, and neither SHALL be a base tile or a pedestal.

#### Scenario: Unmirrored terminal
- **WHEN** a map has a terminal whose 180-degree counterpart is open ground
- **THEN** the map is rejected

### Requirement: Generated maps
A map named `gen-<seed>` SHALL be generated from the seed alone, so the same name gives the same map everywhere. A generated map SHALL follow every other map requirement: mirrored, bases and pedestals in their usual places, every free tile reachable, and three disjoint routes to each pedestal. Only seeds in the map pool SHALL be offered for play, and a seed SHALL enter the pool only after its simulation passes.

#### Scenario: Same name, same map
- **WHEN** the client and the server both build `gen-103`
- **THEN** they get the same tiles

#### Scenario: Unbalanced seed
- **WHEN** a seed's simulation shows the starting side winning 41%
- **THEN** the seed stays out of the pool
