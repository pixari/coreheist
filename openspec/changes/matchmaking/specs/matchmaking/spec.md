## ADDED Requirements

### Requirement: Finding an opponent
A player, with or without an account, SHALL be able to search for an opponent, and SHALL be put in a match with another searching player without either doing anything more. Two searches of the same account SHALL NOT be paired.

#### Scenario: Two searching
- **WHEN** two players with similar ratings are searching
- **THEN** within a few seconds both are in the same match

### Requirement: Close ratings first
The server SHALL pair players with close ratings first and SHALL accept wider differences the longer they wait; after 30 seconds any difference. A guest SHALL be treated as rated 1000.

#### Scenario: Far apart
- **WHEN** only two players far apart in rating are searching
- **THEN** they are paired once both have waited long enough, at most 30 seconds

### Requirement: Nobody waits in the dark
While searching, the player SHALL see how many people are searching and how long they have waited, and SHALL be able at any moment to stop or to play the bot.

#### Scenario: Alone
- **WHEN** nobody else is searching
- **THEN** the screen says so and offers the bot

### Requirement: An opponent who does not come
A found match that has not started within 15 seconds, or that a player leaves before the start, SHALL be closed, and the player still there SHALL be searching again without doing anything.

#### Scenario: Closed tab
- **WHEN** the opponent closes the page just after being found
- **THEN** the other player is told and is searching again
