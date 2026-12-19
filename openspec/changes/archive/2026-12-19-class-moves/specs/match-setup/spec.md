## MODIFIED Requirements

### Requirement: The opening is seeded and fair
The match SHALL be created from a seed. The seed SHALL decide who goes first and the order of each deck. Each player SHALL draw three cards; the player who goes second SHALL draw one more. In the first player's first turn only two units SHALL activate.

#### Scenario: Same seed, same opening
- **WHEN** two matches are created with the same seed, squads, and decks
- **THEN** they have the same first player and the same hands

#### Scenario: First turn of the first player
- **WHEN** the first player has activated two units in their first turn
- **THEN** activating the third unit is rejected

#### Scenario: Second player's hand
- **WHEN** the match starts
- **THEN** the second player holds four cards and the first player three
