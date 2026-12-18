# client Specification

## Purpose

The local prototype: one person against the bot in the browser, drawn only from that person's view.

## Requirements

### Requirement: Local match against the bot
The client SHALL let one person set up and play a match against the bot in the browser, with no server. Setup SHALL offer the map, the squad and the deck, each with a random option, and SHALL reject choices the rules reject.

#### Scenario: Quick start
- **WHEN** the person chooses random for everything and starts
- **THEN** a match begins on the chosen map against the bot, with valid squads and decks for both

### Requirement: The screen shows the view only
Everything the client draws or lists SHALL derive from `view(state, humanSide)`. The match state and the bot's view SHALL NOT be reachable from the rendering or input code.

#### Scenario: Hidden enemy
- **WHEN** an enemy unit stands on a tile the human's side does not see
- **THEN** the board shows no unit there, and at most its last known position

### Requirement: Playing with clicks
Selecting an own unit SHALL highlight the tiles from `moveOptions`; clicking one SHALL move there. Clicking a visible adjacent enemy SHALL attack it; clicking an adjacent ally while carrying SHALL pass the core. A card SHALL be played by choosing it and then its target. The person SHALL be able to end the turn at any time and SHALL be asked to discard when the hand is over five. A rejected intent SHALL be explained in words and SHALL NOT change the board.

#### Scenario: Move
- **WHEN** the person selects a unit and clicks a highlighted tile
- **THEN** the unit moves there and the highlights shrink to its remaining reach

#### Scenario: Rejected
- **WHEN** the engine rejects an intent
- **THEN** a short message says why and the board is unchanged

### Requirement: The bot's turn is visible
The bot SHALL play its turn one intent at a time, at a pace a person can follow, showing only what the human's side sees.

#### Scenario: Bot turn
- **WHEN** the person ends the turn
- **THEN** the bot's visible actions appear one by one and control returns when its turn ends

### Requirement: End of match
When the match ends the client SHALL show the result and its reason, and SHALL offer to play again with the same or new choices.

#### Scenario: Capture
- **WHEN** a side captures
- **THEN** the result screen names the winner and "capture"
