## ADDED Requirements

### Requirement: Ratings are told outside the match view
The server SHALL tell both seats each other's rating, whether the match is rated, and after the end how both ratings moved, in messages apart from the match view. It SHALL NOT send any account ID.

#### Scenario: Nothing about the match
- **WHEN** a seat receives the ratings
- **THEN** the message holds nothing about squads, decks or positions
