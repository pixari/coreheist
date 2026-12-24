## ADDED Requirements

### Requirement: Players go by call signs
Each player SHALL have a call sign made from the shared word lists, remembered on the device and re-drawable in the match settings. Online, the lobby, the face-off, the log, the clock line and the result SHALL name the opponent by its call sign once the server has it.

#### Scenario: Lobby with both players
- **WHEN** the invited player opens the link
- **THEN** both players' lobbies show the two call signs face to face, and whether each squad is in

### Requirement: The match starts with a face-off
Every match SHALL open with a face-off naming both sides, the map and who moves first. It SHALL go by itself within three seconds or on a tap, and SHALL NOT come back when the page is reloaded during the match. Each time the person's turn starts a "Your turn" banner SHALL sweep across the screen without blocking a tap.

#### Scenario: First turn
- **WHEN** a match starts and the person moves first
- **THEN** the face-off shows, then the "Your turn" banner, and the board takes taps as soon as the face-off is gone
