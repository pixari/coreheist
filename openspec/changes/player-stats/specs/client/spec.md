## ADDED Requirements

### Requirement: Play is counted without identifying anyone
The client SHALL tell the site's own cookieless analytics when a match starts and when it finishes, once each per match, with nothing but whether it was against the bot or online. The page about the beta SHALL say so. A blocked or missing analytics script SHALL change nothing in the game.

#### Scenario: A whole match
- **WHEN** a person makes a first move and later the match ends
- **THEN** one start and one finish are counted

#### Scenario: A reload during an online match
- **WHEN** a person reloads the page and the match goes on
- **THEN** its start is not counted again
