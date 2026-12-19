## ADDED Requirements

### Requirement: Turn summary
When the person's turn starts after an opponent turn, the client SHALL show a short summary of that opponent turn, built only from the person's view: hits and downs, core events, cards played and discarded, and how many enemy units were seen moving. If nothing was seen it SHALL say so. The summary SHALL close with an explicit OK or with the person's first action, SHALL NOT reappear for that turn, and SHALL fit a phone screen.

#### Scenario: Something happened
- **WHEN** the bot hit one of the person's units during its turn
- **THEN** the summary at the start of the person's turn names the hit

#### Scenario: Nothing in sight
- **WHEN** the bot's turn happened entirely in the fog
- **THEN** the summary says nothing happened in sight and names no hidden unit

#### Scenario: Closed
- **WHEN** the person taps OK or makes a move
- **THEN** the summary closes and stays closed until the next opponent turn
