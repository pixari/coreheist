## ADDED Requirements

### Requirement: Turn summary
When the person's turn starts after an opponent turn, the client SHALL show a short summary of that opponent turn, built only from the person's view: hits and downs, core events, cards played and discarded, and how many enemy units were seen moving. If nothing was seen it SHALL say so. The summary SHALL go away by itself after a few seconds, or sooner on a tap or the first action, without asking for confirmation, and SHALL fit a phone screen.

#### Scenario: Something happened
- **WHEN** the bot hit one of the person's units during its turn
- **THEN** the summary at the start of the person's turn names the hit

#### Scenario: Nothing in sight
- **WHEN** the bot's turn happened entirely in the fog
- **THEN** the summary says nothing happened in sight and names no hidden unit

#### Scenario: Goes away by itself
- **WHEN** the person does nothing for a few seconds, taps the summary or makes a move
- **THEN** the summary closes without asking for an OK and stays closed until the next opponent turn
