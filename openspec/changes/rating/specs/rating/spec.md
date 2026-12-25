## ADDED Requirements

### Requirement: Every account has a rating
A new account SHALL have a rating of 1000. The rating SHALL move only by finishing rated matches, and SHALL be shown as uncertain until the account has finished 20 of them.

#### Scenario: New account
- **WHEN** a player creates an account
- **THEN** its rating is 1000, marked as uncertain

### Requirement: Which matches are rated
A finished online match between two different accounts SHALL be rated, including rematches and matches ended by forfeit, unless the same two accounts already finished three rated matches in the 24 hours before. Matches with a guest or the bot SHALL NOT be rated.

#### Scenario: Leaving
- **WHEN** a player gives up a rated match or stays away too long
- **THEN** it counts as a loss for that player and a win for the other

#### Scenario: Fourth match in a day
- **WHEN** the same two players finish a fourth match within 24 hours
- **THEN** both ratings stay as they are, and the match is in both histories

#### Scenario: Guest
- **WHEN** a signed-in player beats a guest
- **THEN** the rating does not move

### Requirement: How much it moves
The rating SHALL follow the Elo formula with a scale of 400, counting a draw as half a win, with a step of 40 for an account's first 20 rated matches and 20 after. Both ratings SHALL move in the same step that keeps the match.

#### Scenario: Equal players
- **WHEN** two new players finish a match
- **THEN** the winner has 1020 and the loser 980

#### Scenario: Surprise
- **WHEN** a player beats one rated 200 points higher
- **THEN** the gain is larger than for beating an equal

### Requirement: The rating is seen
Both players SHALL see before the start each other's rating and whether the match is rated. After a rated match each SHALL see how much their own rating moved, also later in their history.

#### Scenario: Before the start
- **WHEN** two signed-in players are in the lobby
- **THEN** each sees both ratings and that the match is rated
