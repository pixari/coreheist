## ADDED Requirements

### Requirement: Seats and accounts
A seat SHALL belong to the account signed in when it was taken, or to a guest, until the match ends, whatever happens to the session meanwhile. The account SHALL come only from the session, never from what the client says, and a request from another site SHALL count as a guest. The other seat SHALL be told only the player's name, outside the match view.

#### Scenario: Claimed account
- **WHEN** a client without a session asks for a seat and names an account in its message
- **THEN** it takes the seat as a guest

#### Scenario: Sign-out during a match
- **WHEN** a player signs out on another tab and finishes the match
- **THEN** the match enters that player's history
