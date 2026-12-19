# server Specification

## Purpose

The online match server: it holds each match, applies the seats' intents with the rules, sends each seat only its view, keeps the turn clock and the disconnect time, and records the match.

## Requirements

### Requirement: The server decides
The match server SHALL hold the only copy of a match state and SHALL change it only by applying a seat's intent with `@coreheist/rules`. It SHALL refuse an intent out of turn, a malformed intent and any intent the rules reject, SHALL tell that seat why, and SHALL NOT change the state.

#### Scenario: Out of turn
- **WHEN** a seat sends an intent while the other seat is playing
- **THEN** the seat gets `refused` with `not_your_turn` and nothing changes

#### Scenario: Malformed
- **WHEN** a seat sends a message that is not a valid intent
- **THEN** it is refused and the room keeps running

### Requirement: A seat sees only its view
After every change the server SHALL send each seat `view(state, side)` for that seat and nothing else about the match. No shared state SHALL be synchronised to clients.

#### Scenario: Fog holds over the network
- **WHEN** an enemy unit stands on a tile a seat does not see
- **THEN** nothing that seat receives contains that unit

### Requirement: Two seats and a setup
A match room SHALL take two seats. Each seat SHALL send a squad and a deck; the server SHALL validate them with the rules and SHALL start the match when both seats are ready, on a seed the clients do not choose.

#### Scenario: Start
- **WHEN** both seats have sent a valid squad and deck
- **THEN** each seat receives its first view

### Requirement: Reconnect
When a seat drops during a match the server SHALL keep the seat for two minutes, SHALL tell the other seat, and SHALL give the seat back, with its current view, to a client that reconnects with the seat's token.

#### Scenario: Dropped and back
- **WHEN** a player's connection drops on their turn and they reconnect within two minutes
- **THEN** they are on the same side, receive their view and finish the match

### Requirement: Emulated players
The project SHALL have emulated players: bots that join through the real server as two clients and play whole matches from the views they receive. Tests SHALL run them, including a dropped connection and several matches at once.

#### Scenario: Load check
- **WHEN** 100 emulated matches run at once against one server
- **THEN** every match ends, both seats agree on the result, and no seat receives a view for the other side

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
