## ADDED Requirements

### Requirement: Which matches are kept
A finished online match SHALL enter the history of each signed-in player who took a seat in it. A finished match against the bot SHALL enter the history of the signed-in player who sent it only if replaying it gives its recorded result. Matches played as a guest SHALL NOT be added later.

#### Scenario: One player signed in
- **WHEN** a signed-in player finishes an online match against a guest
- **THEN** the match is in the player's history, against "Guest"

#### Scenario: Forfeit
- **WHEN** a match ends because the opponent stayed away too long
- **THEN** it is in the history as a win by forfeit

#### Scenario: Altered bot match
- **WHEN** a browser sends a bot match whose replay gives a different result
- **THEN** it does not enter the history

### Requirement: What the history shows
The history SHALL list matches from the newest, in pages, each with result, how it ended, opponent, map and light, the player's own squad, turns and date. It SHALL NOT show the opponent's squad or deck, or anything else the fog may have hidden.

#### Scenario: Fog holds after the match
- **WHEN** a player reads their history
- **THEN** nothing they receive contains the opponent's squad, deck or moves

### Requirement: The history is private
A player SHALL receive only their own history.

#### Scenario: Signed out
- **WHEN** someone without a session requests a history
- **THEN** the server answers 401
