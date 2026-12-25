## ADDED Requirements

### Requirement: Statistics for the owner
The server SHALL show, to a holder of the notes token only, how many matches were begun and finished per day, against the bot and online, how many accounts were created per day, how many accounts exist, and how many of them finished at least one and at least two matches. It SHALL show no name, ID or other data of a single player.

#### Scenario: With the token
- **WHEN** the owner enters the token on the statistics page
- **THEN** the page shows the numbers, and that browser is not asked again until the token changes or 90 days pass

#### Scenario: Without the token
- **WHEN** someone opens the page or asks for its JSON without the token
- **THEN** no number is shown

#### Scenario: Guessing the token
- **WHEN** an address keeps sending wrong tokens to the page
- **THEN** the server refuses further attempts for a while

#### Scenario: Accounts unavailable
- **WHEN** the accounts cannot be opened
- **THEN** the page still shows the matches and says that the accounts are missing
