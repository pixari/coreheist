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

### Requirement: Play a person by link
The setup screen SHALL offer to play a friend: it SHALL create a match on the server with the chosen map, squad and deck and SHALL show a link to copy or share. Opening the link SHALL let the second person pick a squad and deck and join. During the match the client SHALL draw only the views the server sends, SHALL show the seconds left in the current turn, and SHALL name the other side "your opponent". After a reload during a match the client SHALL reconnect to the same seat.

#### Scenario: Link
- **WHEN** one person creates a match and another opens its link and joins
- **THEN** both see the board from their own side and the player who starts can play

#### Scenario: Clock
- **WHEN** it is a person's turn online
- **THEN** the top bar shows the seconds left, and when they run out the turn passes to the opponent

#### Scenario: Reload
- **WHEN** a person reloads the page during a match
- **THEN** they are back in the same match on the same side

### Requirement: Phone-first game screen

The game screen SHALL put the turn, the clock and the cores' state in a top bar with a menu (rules,
note, log), and the squad, the hand and End turn at the bottom within reach of a thumb. A card's full
text SHALL show while the card is chosen. The camera SHALL frame the board in the space between the
bars.

#### Scenario: Playing upright on a phone

- **WHEN** a match starts on a phone held upright
- **THEN** End turn, the squad tokens and the cards are on screen and tappable, and the board is not
  hidden behind the bars

#### Scenario: Reading a card

- **WHEN** the person taps a card
- **THEN** its full text shows above the squad until the card is played or tapped again

### Requirement: Playable on a phone
The client SHALL be fully playable on a phone in portrait and in landscape, with touch only. A tap SHALL act like a click; one finger dragging SHALL rotate the camera and two fingers SHALL zoom and pan. No action SHALL need a keyboard, a right button or a hover. On a narrow screen no control SHALL be cut off or hidden under another panel. Every change to the client SHALL keep this true.

#### Scenario: Tap to play
- **WHEN** the person taps an own unit and then a highlighted tile on a phone
- **THEN** the unit is selected and moves there, as with a mouse click

#### Scenario: Drag is not a tap
- **WHEN** the person drags or pinches on the board
- **THEN** the camera moves and no tile is chosen

#### Scenario: Portrait screen
- **WHEN** the match starts on a phone held upright
- **THEN** the whole board is in view and every own unit, card and the end turn button can be tapped

### Requirement: Turn summary
When the person's turn starts after an opponent turn, the client SHALL show a short summary of that opponent turn, built only from the person's view: hits and downs, core events, cards played and discarded, and how many enemy units were seen moving. The summary SHALL go away by itself after a few seconds, or sooner on a tap or the first action, without asking for confirmation, and SHALL fit a phone screen.

#### Scenario: Something happened
- **WHEN** the bot hit one of the person's units during its turn
- **THEN** the summary at the start of the person's turn names the hit

#### Scenario: Goes away by itself
- **WHEN** the person does nothing for a few seconds, taps the summary or makes a move
- **THEN** the summary closes without asking for an OK and stays closed until the next opponent turn

### Requirement: Summary only when something was seen
The summary SHALL appear only when the person saw something in the opponent turn: a hit, a card, a core event or an enemy moving in sight. After a quiet turn it SHALL NOT appear; the turn stays in the log.

#### Scenario: Nothing in sight
- **WHEN** the bot's turn happened entirely in the fog
- **THEN** no summary appears and no hidden unit is named

### Requirement: Vault board

The board SHALL be drawn as a vault at night with holographic game marks: the own side in blue and
the enemy in orange (each piece with a ring of its colour), each class with its own figure, glowing
cores, and fog as a dark veil. The scene SHALL use at most one shadow-casting light. Walls, climbable crates, slow ground, terminals and bases SHALL each look different.

#### Scenario: Reading the board

- **WHEN** a match starts
- **THEN** own pieces glow blue, enemy pieces orange, and walls are taller than crates

### Requirement: The look is a theme

Every mesh and material of the board SHALL come from a theme module; the board logic SHALL NOT
create materials of its own, and redrawing SHALL reuse the theme's shared geometries and materials.

#### Scenario: Many redraws

- **WHEN** the same view is drawn a hundred times
- **THEN** the number of distinct materials in the scene does not grow

### Requirement: Moves follow their path
When a unit moves, the board SHALL animate it along the tiles of its path, not in a straight line, and SHALL show climbing onto or off high ground.

#### Scenario: Around a wall
- **WHEN** a unit walks around a wall to a crate
- **THEN** it is drawn going around the wall and stepping up, never through the wall
