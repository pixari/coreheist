## ADDED Requirements

### Requirement: Public writes are bounded

The server SHALL limit notes and recordings sent without a token: per address, by body size
(128 KB) and by a total data budget on disk, answering 429, 413 and 507. It SHALL replay a recording
only if it names a catalog or generated map and has at most 3000 moves.

#### Scenario: A flood of notes

- **WHEN** one address sends notes faster than its allowance
- **THEN** the extra ones are refused with 429 and nothing is written

#### Scenario: A made-up map

- **WHEN** a recording carries map rows or an unknown map name
- **THEN** it is refused with 400 without being replayed

### Requirement: Matches are bounded

The match server SHALL limit matchmaking per address, keep at most 500 rooms open, and drop a client
that sends more than 30 messages a second; a dropped client counts as disconnected.

#### Scenario: A flooding client

- **WHEN** a client sends more than 30 messages in a second
- **THEN** its connection is closed and its opponent is told it is away

### Requirement: Safe responses

Every response SHALL carry a content security policy allowing only this server, `nosniff`,
`no-referrer` and `frame-ancestors 'none'`. The reading token SHALL be compared in constant time.

#### Scenario: The game under the policy

- **WHEN** two browsers play a match through the production server
- **THEN** no content security policy violation is reported
