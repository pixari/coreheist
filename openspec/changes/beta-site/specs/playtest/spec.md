## ADDED Requirements

### Requirement: Feedback outside a match
A person SHALL be able to send feedback without playing a match: a mood from 1 to 5, a kind (bug, idea, confusing, praise) and a message. A mood or a message SHALL be enough. The form SHALL ask for no contact data and SHALL say what else is sent with it.

#### Scenario: Sent
- **WHEN** the person sends the form and the game server accepts it
- **THEN** it is kept with the notes, marked as feedback, and the screen thanks the person

#### Scenario: Not sent
- **WHEN** the game server cannot be reached or refuses the feedback
- **THEN** the screen says it was not sent and the person's text is still there to send again
