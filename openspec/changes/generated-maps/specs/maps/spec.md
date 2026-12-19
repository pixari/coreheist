## ADDED Requirements

### Requirement: Generated maps
A map named `gen-<seed>` SHALL be generated from the seed alone, so the same name gives the same map everywhere. A generated map SHALL follow every other map requirement: mirrored, bases and pedestals in their usual places, every free tile reachable, and three disjoint routes to each pedestal. Only seeds in the map pool SHALL be offered for play, and a seed SHALL enter the pool only after its simulation passes.

#### Scenario: Same name, same map
- **WHEN** the client and the server both build `gen-103`
- **THEN** they get the same tiles

#### Scenario: Unbalanced seed
- **WHEN** a seed's simulation shows the starting side winning 41%
- **THEN** the seed stays out of the pool
