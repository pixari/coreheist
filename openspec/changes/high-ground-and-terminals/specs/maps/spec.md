## ADDED Requirements

### Requirement: High ground and terminals on maps
A map MAY mark tiles as high ground (`^`) or terminals (`T`). Both SHALL respect the mirror rule, and neither SHALL be a base tile or a pedestal.

#### Scenario: Unmirrored terminal
- **WHEN** a map has a terminal whose 180-degree counterpart is open ground
- **THEN** the map is rejected
