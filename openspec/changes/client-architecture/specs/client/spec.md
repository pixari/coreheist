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

### Requirement: Screens outside the match
The client SHALL offer, outside a match, a home screen (squad, deck, opponent, map and light, and one button to play), squad and deck editors, match settings, a lobby for a match by link, a result screen with the playtest note, and the rules. They SHALL be built from design-system components, SHALL follow the phone's back button, and SHALL remember the squad and deck on the device. A swipe back SHALL NOT leave a running match; the match menu SHALL offer to leave it.

#### Scenario: Back during a match
- **WHEN** the person goes back with the browser or phone during a match that has not ended
- **THEN** the match stays on screen and a message says to use the menu to leave it

#### Scenario: Coming back the next day
- **WHEN** the person reloads the page after editing their squad and deck
- **THEN** the home screen shows the same squad and deck

### Requirement: Match on the phone
The match screen SHALL keep the status (turn, cores, menu) at the top and every control under the thumb (coach line, unit moves, End turn, squad, hand), and SHALL leave the board between them. On a touch screen a tap on a destination or an enemy SHALL first show what would happen (the path, or the attack with its damage and the health left) and only a second tap SHALL act. The numbers shown SHALL come from the side's view and SHALL equal what the engine does.

#### Scenario: Moving by touch
- **WHEN** the person taps a unit, then a green tile
- **THEN** the path and its end are drawn and the coach line says to tap again; the unit has not moved
- **WHEN** the person taps the same tile again
- **THEN** the unit moves there

#### Scenario: Seeing an attack before making it
- **WHEN** the person taps an enemy their selected unit can reach
- **THEN** the target is marked and the coach line gives the damage, whether it is a surprise, and the health left

#### Scenario: Knowing where it is dangerous
- **WHEN** a unit is choosing its move and enemies are in sight
- **THEN** the tiles those enemies can strike next turn are tinted

