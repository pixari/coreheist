## ADDED Requirements

### Requirement: Phone-first game screen

The game screen SHALL put the turn, the clock and the cores' state in a top bar with a menu (rules,
note, log), and the squad, the hand and End turn at the bottom within reach of a thumb. A card's full
text SHALL show while the card is chosen. The camera SHALL frame the board in the space between the
bars.

#### Scenario: Playing upright on a phone

- **WHEN** a match starts on a phone held upright
- **THEN** End turn, the squad tokens and the cards are on screen and tappable, and the board is not
  hidden behind the bars

#### Scenario: Reading a card

- **WHEN** the person taps a card
- **THEN** its full text shows above the squad until the card is played or tapped again
