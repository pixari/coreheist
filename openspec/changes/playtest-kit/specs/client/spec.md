## ADDED Requirements

### Requirement: The screen says what to do next
The client SHALL show when every own unit has acted and the turn should end, which enemies can be attacked now or after a move (attacks are orthogonal only), when an own unit carries the enemy core and which tiles win, when the own core is stolen or dropped, and when a card is waiting for its target.

#### Scenario: All units done
- **WHEN** no own unit can move or act any more
- **THEN** a banner says so and the End turn button is highlighted

#### Scenario: Attack after a move
- **WHEN** the selected unit can reach a tile orthogonally next to a visible enemy
- **THEN** the enemy is framed in red, and clicking it moves the unit there and attacks

#### Scenario: Carrier
- **WHEN** an own unit carries the enemy core
- **THEN** the own base tiles glow and a banner says to bring the core there

#### Scenario: Card mode
- **WHEN** a card waits for its target
- **THEN** a banner names the card and how to cancel, and the board is framed
