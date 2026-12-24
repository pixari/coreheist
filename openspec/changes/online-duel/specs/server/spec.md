## ADDED Requirements

### Requirement: Call signs between seats
The match server SHALL accept a call sign with a seat's setup only if the shared word lists make it, and SHALL send both seats the call signs by side whenever one is set, and to a seat when it joins or reconnects.

#### Scenario: A typed name
- **WHEN** a client sends a setup with a name the word lists do not make
- **THEN** the name is ignored and the seat has no call sign

### Requirement: Rematch in the same room
After a match has ended, the server SHALL record each seat's rematch ask and tell both seats. When both have asked, it SHALL start a new match in the same room with the same map and modifier, swap the seats' sides, keep each seat's loadout and call sign, and reset the turn clock and disconnect budgets. A seat that leaves or drops SHALL cancel any pending ask, and an ask made when the other seat has gone SHALL be refused.

#### Scenario: One leaves
- **WHEN** one seat has asked and the other leaves the room
- **THEN** the ask is cancelled and a new ask is refused with `opponent_left`

### Requirement: Quick signals relayed
The server SHALL relay a quick signal to both seats only if its id is on the shared list and the match has started, and SHALL drop a seat's signal sent less than three seconds after its previous one.

#### Scenario: Flood
- **WHEN** a seat sends three signals within a second
- **THEN** only the first reaches the seats
