## MODIFIED Requirements

### Requirement: Simulation before play
A map SHALL enter play only after at least 400 simulated bot matches on it, played by the strongest bot on both sides, show fewer than 20% draws and the starting side winning 45–55%. When a stronger bot arrives, every map in play SHALL be simulated again, and a map that fails SHALL be changed or taken out of play.

#### Scenario: Too many draws
- **WHEN** a map's simulation shows 31% draws
- **THEN** the map stays out of play

#### Scenario: A stronger bot finds a bias
- **WHEN** a map that passed with the earlier bot shows the starting side winning 42% with the stronger bot
- **THEN** the map is changed and simulated again before the next release
