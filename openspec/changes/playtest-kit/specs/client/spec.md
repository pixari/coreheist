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

### Requirement: No wasted cards, clear refusals
The client SHALL refuse to play Aim on a unit that cannot attack again this turn, saying why, and SHALL say that a unit has already attacked when the person clicks an enemy with a unit that has no attack left. The squad panel SHALL say how returns work at this point of the match.

#### Scenario: Aim after the attack
- **WHEN** the person plays Aim on a unit that has already attacked this turn
- **THEN** the card stays in the hand and a message says to play Aim before attacking

#### Scenario: Ending the turn from the banner
- **WHEN** every unit has acted and the person clicks the "All your units have acted" banner
- **THEN** the turn ends
