## ADDED Requirements

### Requirement: Playable on a phone
The client SHALL be fully playable on a phone in portrait and in landscape, with touch only. A tap SHALL act like a click; one finger dragging SHALL rotate the camera and two fingers SHALL zoom and pan. No action SHALL need a keyboard, a right button or a hover. On a narrow screen no control SHALL be cut off or hidden under another panel. Every change to the client SHALL keep this true.

#### Scenario: Tap to play
- **WHEN** the person taps an own unit and then a highlighted tile on a phone
- **THEN** the unit is selected and moves there, as with a mouse click

#### Scenario: Drag is not a tap
- **WHEN** the person drags or pinches on the board
- **THEN** the camera moves and no tile is chosen

#### Scenario: Portrait screen
- **WHEN** the match starts on a phone held upright
- **THEN** the whole board is in view and every own unit, card and the end turn button can be tapped
