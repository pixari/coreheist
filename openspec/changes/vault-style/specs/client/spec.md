## ADDED Requirements

### Requirement: Vault board

The board SHALL be drawn as a vault at night with holographic game marks: the own side in blue and
the enemy in orange (each piece with a ring of its colour), each class with its own figure, glowing
cores, and fog as a dark veil. The scene SHALL use at most one shadow-casting light. Walls, climbable crates, slow ground, terminals and bases SHALL each look different.

#### Scenario: Reading the board

- **WHEN** a match starts
- **THEN** own pieces glow blue, enemy pieces orange, and walls are taller than crates

### Requirement: The look is a theme

Every mesh and material of the board SHALL come from a theme module; the board logic SHALL NOT
create materials of its own, and redrawing SHALL reuse the theme's shared geometries and materials.

#### Scenario: Many redraws

- **WHEN** the same view is drawn a hundred times
- **THEN** the number of distinct materials in the scene does not grow
