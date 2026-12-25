## ADDED Requirements

### Requirement: The camera stays where the person put it
Choosing a card, a unit or an action SHALL NOT move the camera. When the bars around the board change size, the board SHALL be framed again keeping the turn, tilt, zoom and pan the person gave the camera.

#### Scenario: Picking a card after turning the board
- **WHEN** the person turns the board and then picks a card
- **THEN** every tile stays where it was on the screen

### Requirement: A lost core is told
When a carrier drops a core, the log and the turn summary SHALL say in one line what made it drop (a shove, a hook, the carrier going down) and whose core it is. While the enemy core lies on the ground, the summary and the coach line SHALL say so and how to pick it up again.

#### Scenario: Shoved carrier
- **WHEN** the enemy Guardian shoves the person's Runner carrying the enemy core
- **THEN** the summary reads "Enemy Guardian shoved your Runner back: it dropped the enemy core." and says the core is on the ground

### Requirement: Shove offered on the attack
When a Guardian's attack on an adjacent enemy is previewed and that enemy can be shoved, the client SHALL offer Shove next to Attack, and the coach line SHALL name the choice.

#### Scenario: Aiming with a Guardian
- **WHEN** the person previews a Guardian's attack on an adjacent enemy with a free tile behind it
- **THEN** the buttons read Attack, Shove and Cancel, and Shove pushes the enemy back
