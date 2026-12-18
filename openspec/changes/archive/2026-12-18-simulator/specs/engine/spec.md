## ADDED Requirements

### Requirement: Move options from the view
The rules library SHALL expose `moveOptions(view, unitId)`, listing the tiles an own unit can reach now with the cost and path of each, computed from the side's view with the same path search the engine uses. Each own unit in a view SHALL carry the half-steps it may still move.

#### Scenario: Options match the engine
- **WHEN** a side moves a unit to any tile listed by `moveOptions` and no hidden enemy stands on the path
- **THEN** the engine accepts the move and the unit ends on that tile

#### Scenario: No leak
- **WHEN** a hidden enemy stands inside a unit's reach
- **THEN** the options are the same as if the enemy were not there
