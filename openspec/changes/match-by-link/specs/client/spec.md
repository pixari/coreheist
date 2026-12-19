## ADDED Requirements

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
