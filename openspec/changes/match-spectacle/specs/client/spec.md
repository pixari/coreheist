## MODIFIED Requirements

### Requirement: Vault board

The board SHALL be drawn as a vault with holographic game marks: the own side in blue and the enemy in
orange (each piece with a ring of its colour), each class with its own figure, and glowing cores. The
scene SHALL use at most one shadow-casting light. Walls, climbable crates, slow ground, terminals and
bases SHALL each look different, on seen and on unseen tiles. Unseen tiles SHALL be drawn darker and
without colour, with a visible border around the seen area.

#### Scenario: Reading the board

- **WHEN** a match starts
- **THEN** own pieces glow blue, enemy pieces orange, and walls are taller than crates

#### Scenario: Reading the fog

- **WHEN** part of the board is not seen
- **THEN** its walls, crates and pedestals can still be made out, and the border of the seen area is clear

## ADDED Requirements

### Requirement: Actions look like what they are

Pieces SHALL be animated: walking, climbing, striking, being hit, falling and returning SHALL each look
different. An attack, a takedown, a played card and every change of a core SHALL have a visible effect
where it happened. An effect SHALL be shown only for events in the person's own view, and SHALL NOT
delay the person's next action.

#### Scenario: A takedown

- **WHEN** an attack downs a unit in sight
- **THEN** the attacker strikes, the target falls and disappears, and the effect ends within about a second

#### Scenario: Out of sight

- **WHEN** something happens that the person's side does not see
- **THEN** the board shows no effect for it

### Requirement: The camera marks the big moments

At the start of a match the camera SHALL move to its place, and hits, takedowns and core thefts SHALL
move it briefly. Any touch or click SHALL end the entrance at once. The person's own camera angle SHALL
be kept. When the device asks for reduced motion, the camera SHALL NOT move by itself.

#### Scenario: Reduced motion

- **WHEN** the device asks for reduced motion and a unit is taken down
- **THEN** the camera stays still

### Requirement: Smooth on phones

The board SHALL lower its drawing quality by itself when frames take too long, and SHALL draw less
often while nothing moves.

#### Scenario: A slow phone

- **WHEN** frames stay slow for a couple of seconds
- **THEN** the board is drawn at a lower resolution and the match stays playable
