## ADDED Requirements

### Requirement: Disconnect time
During a match each player SHALL have 2 minutes of disconnection in total. While a player is disconnected its turn clock SHALL stop, so no turn is lost; the opponent SHALL see how long it has left to come back. When the time runs out, or a player leaves a running match on purpose, that player SHALL lose by forfeit and the match SHALL end for good.

#### Scenario: Back in time
- **WHEN** a player drops for 40 seconds in its own turn with 20 seconds left, then comes back
- **THEN** its turn resumes with 20 seconds and 80 seconds of disconnection remain for the match

#### Scenario: Gone too long
- **WHEN** a disconnected player has used its 2 minutes
- **THEN** the opponent wins by forfeit, and reconnecting does not reopen the match
