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

### Requirement: Rematch in the same room
At the end of an online match, while both players are still in the room, each SHALL be able to ask for a rematch from the result screen; the other SHALL see the ask. When both have asked, a new match SHALL start in the same room on the same map with sides swapped, each player keeping squad, deck and call sign. Once the opponent has left, the result SHALL offer a new match instead.

#### Scenario: Both say yes
- **WHEN** one player asks for a rematch and the other accepts
- **THEN** both see the face-off of a new match, without a new link, each on the other side of the board

### Requirement: Quick signals
Online, a player SHALL be able to send one of a fixed list of phrases from the match screen; both players SHALL see it for a few seconds under the top bar with the sender's call sign, and the receiver SHALL hear a short cue. A player SHALL be able to mute the opponent's signals; the choice SHALL be remembered on the device. There SHALL be no free text.

#### Scenario: Muted
- **WHEN** the person has muted signals and the opponent sends one
- **THEN** nothing is shown or heard on the person's screen

### Requirement: A lost connection is visible
During an online match, when the opponent's connection drops the person SHALL see a red notice with the time the opponent has left to come back; when the person's own connection drops they SHALL see that it is reconnecting and that their turn clock is paused. Both notices SHALL go when the connection is back.

#### Scenario: The guest's network drops and returns
- **WHEN** one player's network goes away for a few seconds and comes back
- **THEN** the other player sees the countdown, the player sees "reconnecting", and the match carries on afterwards

### Requirement: The game calls the player back
An invite link SHALL carry the sender's call sign, and the invited player's home SHALL name who challenges them when the call sign is valid. While the page is in the background, its title SHALL say when the person's turn starts or the opponent joins the lobby. On phones that vibrate, the big moments (own turn, a core taken, a unit down, the end) SHALL buzz briefly, only while sound effects are on.

#### Scenario: Waiting in another tab
- **WHEN** the person waits for the opponent's turn in another tab and their turn starts
- **THEN** the game's tab title starts with "● Your turn" until the person comes back

### Requirement: The match in numbers
The result screen SHALL show the person's numbers for the match (damage dealt and taken, enemies downed, units lost, cards played, tiles moved), counted only from the events in the person's own view.

#### Scenario: An unseen enemy move
- **WHEN** an enemy walked where the person never saw it
- **THEN** none of the person's numbers changes because of it
