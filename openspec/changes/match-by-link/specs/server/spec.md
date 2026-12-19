## ADDED Requirements

### Requirement: Turn clock
Each turn of a match on the server SHALL last at most 30 seconds. When a turn starts the server SHALL tell both seats whose turn it is and how many milliseconds it has. When the time runs out the server SHALL end that turn as it stands, first discarding cards over the hand limit from the end of the hand. A seat that comes back after a drop SHALL be told the time left.

#### Scenario: Nobody plays
- **WHEN** the player whose turn it is does nothing for 30 seconds
- **THEN** the turn ends and the other seat's turn starts with a fresh clock

### Requirement: One port
The production server SHALL serve the site, the playtest notes and the match server on one port, with matches reachable over WebSocket on the same host as the page.

#### Scenario: Same host
- **WHEN** a browser opens the site and starts a match by link
- **THEN** it connects to the match server on the same host and port, with no other address to configure
