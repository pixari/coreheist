## Purpose

The contract of the rules library: a pure, deterministic API over plain JSON state that the client, the simulator, and the server share.

## Requirements

### Requirement: A pure API
The rules library SHALL expose `createMatch(config)`, `apply(state, side, intent)`, and `view(state, side)`. None of them SHALL perform I/O, read the clock, or use randomness other than the generator stored in the state. `apply` SHALL NOT mutate its input.

#### Scenario: Input untouched
- **WHEN** `apply` is called with a state and a valid intent
- **THEN** the original state object is unchanged and a new state is returned

### Requirement: Deterministic matches
Two matches created from the same config and fed the same intents SHALL produce identical states and events.

#### Scenario: Replay
- **WHEN** a recorded list of intents is applied to a new match with the same config
- **THEN** the final state equals the recorded final state

### Requirement: Plain JSON state
The match state SHALL be serialisable to JSON and back without loss.

#### Scenario: Round trip
- **WHEN** a state is serialised and parsed back
- **THEN** applying the same intent to both gives equal results

### Requirement: Invalid intents are rejected with a reason
An intent that breaks a rule, that the side could not make from its own view, or that comes from the side not in turn SHALL be rejected with a stable error code, and the state SHALL NOT change.

#### Scenario: Out of turn
- **WHEN** the side not in turn submits an intent
- **THEN** it is rejected with `not_your_turn`

#### Scenario: Pending discard
- **WHEN** a side holding more than five cards submits anything but a discard
- **THEN** it is rejected with `must_discard`

### Requirement: Move options from the view
The rules library SHALL expose `moveOptions(view, unitId)`, listing the tiles an own unit can reach now with the cost and path of each, computed from the side's view with the same path search the engine uses. Each own unit in a view SHALL carry the half-steps it may still move.

#### Scenario: Options match the engine
- **WHEN** a side moves a unit to any tile listed by `moveOptions` and no hidden enemy stands on the path
- **THEN** the engine accepts the move and the unit ends on that tile

#### Scenario: No leak
- **WHEN** a hidden enemy stands inside a unit's reach
- **THEN** the options are the same as if the enemy were not there
