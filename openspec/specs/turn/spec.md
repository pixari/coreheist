## Purpose

The structure of a turn: classic turns, where a side acts with its whole squad and then hands over.

## Requirements

### Requirement: Sides take whole turns
Play SHALL alternate between the two sides. In its turn a side SHALL activate each of its units on the field at most once, in any order, and then end the turn. Ending the turn SHALL be allowed at any time.

#### Scenario: Ending early
- **WHEN** a side ends its turn before activating every unit
- **THEN** the other side's turn begins

#### Scenario: A unit acts twice
- **WHEN** a unit that has already activated this turn is selected again
- **THEN** the intent is rejected

### Requirement: An activation is a move then one action
An activation SHALL be a move, possibly split into several steps within the unit's move budget, followed by at most one action: Attack or Pass the core. Selecting another unit SHALL end the current unit's activation. Taking an action SHALL end the activation, except a second attack granted by Assault.

#### Scenario: Move after acting
- **WHEN** a unit has attacked and then a move is submitted for it
- **THEN** the move is rejected

#### Scenario: Switching units
- **WHEN** a unit has moved and the player activates another unit
- **THEN** the first unit's activation ends without an action

#### Scenario: Split move
- **WHEN** a unit with move 4 moves 2 tiles and then 2 more
- **THEN** both moves are accepted and a third is rejected

### Requirement: The start of a turn
At the start of a side's turn, in this order: downed units due to return SHALL return; the side SHALL draw one card if its deck is not empty; a side holding more than five cards SHALL discard down to five, choosing which.

#### Scenario: Empty deck
- **WHEN** a side starts its turn with an empty deck
- **THEN** it draws nothing and the turn goes on

#### Scenario: Six cards
- **WHEN** a side holds six cards after drawing
- **THEN** it discards one card of its choice before acting

### Requirement: One card per turn
A side SHALL play at most one card per turn, at any moment of its turn between activations or within an activation as the card allows.

#### Scenario: A second card
- **WHEN** a side has played a card this turn and plays another
- **THEN** the second card is rejected

### Requirement: Intents, not results
The player SHALL submit intents (activate a unit, move to a tile, attack a unit, pass the core, play a card with its targets, discard, end the turn). The rules SHALL compute paths and results and SHALL reject any intent that the side could not make from its own view.

#### Scenario: Attacking an unseen enemy
- **WHEN** a side submits an attack on an enemy it cannot see
- **THEN** the intent is rejected exactly as an attack on an empty tile would be

### Requirement: Terminals
At the end of a side's turn, each of its units standing on a terminal SHALL draw one card for its side, if its deck has one. The hand limit is checked at the start of the side's next turn, as usual.

#### Scenario: Holding a terminal
- **WHEN** a side ends its turn with one unit on a terminal
- **THEN** it draws one card before the other side's turn starts
