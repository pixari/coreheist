## ADDED Requirements

### Requirement: Optional sound effects and soundtrack
The client SHALL play sound effects for the player's own actions and for the match events the player's
view contains, and SHALL play a soundtrack whose tension follows the match. Effects and soundtrack SHALL
each be switched on or off from the match settings and from the match menu, and the choice SHALL be
remembered on the device. No sound SHALL reveal anything the player's view does not show.

#### Scenario: First match
- **WHEN** a person opens the site and taps Play
- **THEN** effects and soundtrack play, starting with that first tap

#### Scenario: Music off
- **WHEN** the person turns Music off in the match menu
- **THEN** the soundtrack fades out within two seconds, effects keep playing, and the next visit starts with music off

#### Scenario: A core is taken
- **WHEN** either core leaves its pedestal
- **THEN** the person hears an alarm if it is their own core, a pickup if it is the opponent's, and the soundtrack's tension rises

#### Scenario: Unseen enemy
- **WHEN** an enemy moves where the person cannot see
- **THEN** no sound is played for that move
