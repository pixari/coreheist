## ADDED Requirements

### Requirement: Layered client
The client SHALL be split into the layers `app`, `screens`, `match`, `board`, `ui` and `platform`, and each layer SHALL import only the layers allowed by `docs/architecture/client.md`. A forbidden import SHALL fail `pnpm check`.

#### Scenario: A component reaches into the match
- **WHEN** a file in `ui/` imports from `match/`
- **THEN** lint fails and names the forbidden import

### Requirement: One source for the look
Colours, type, spacing, corner cuts, glows and motion SHALL come from typed design tokens. The interface styles and the 3D theme SHALL read the same tokens.

#### Scenario: Changing a team colour
- **WHEN** the own-team colour token changes
- **THEN** the interface and the pieces on the board both use the new colour, with no other edit

### Requirement: Card faces and badges from data
Card faces, card kinds, class badges and their icons SHALL be built from catalogs keyed by the rules' card and class ids. Every card and class SHALL have a catalog entry.

#### Scenario: A card without an entry
- **WHEN** a card id exists in the rules but not in the catalog
- **THEN** the catalog completeness test fails

### Requirement: Component gallery
Every design-system component SHALL have Storybook stories for its states at phone size. The stories SHALL run as tests in `pnpm check`, and their images SHALL be compared to committed snapshots in CI.

#### Scenario: A style change breaks a component
- **WHEN** a change alters how a component looks
- **THEN** the visual snapshot check fails until the new image is reviewed and committed
