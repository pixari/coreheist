## Purpose

How a match starts: squads, decks, starting positions, the opening hand, and who goes first.

## Requirements

### Requirement: A squad is three units
Each player SHALL field exactly three units chosen from the classes Runner, Scout, and Guardian, with at most two of the same class.

| Class | Health | Move | Sight | Damage | Trait |
| --- | --- | --- | --- | --- | --- |
| Runner | 3 | 4 | 3 | 1 | Carries the core without slowing down |
| Scout | 3 | 3 | 5 | 1 | Sees farthest |
| Guardian | 5 | 3 | 3 | 1 | Lasts longest |

#### Scenario: Three of a kind
- **WHEN** a player submits a squad of three Guardians
- **THEN** the squad is rejected

#### Scenario: Two of a kind
- **WHEN** a player submits Runner, Runner, Scout
- **THEN** the squad is accepted

### Requirement: A deck is eight cards
Each player SHALL bring a deck of exactly eight cards from the catalog, with at most two copies of the same card. Squad and deck SHALL stay hidden from the opponent.

#### Scenario: Three copies
- **WHEN** a player submits a deck with three copies of Sprint
- **THEN** the deck is rejected

### Requirement: Units start on their base
At the start of the match each unit SHALL stand on a distinct tile of its side's base.

#### Scenario: Starting positions
- **WHEN** the match starts
- **THEN** the three units of each side occupy the three tiles of their base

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
