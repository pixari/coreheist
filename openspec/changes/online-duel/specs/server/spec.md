## ADDED Requirements

### Requirement: Call signs between seats
The match server SHALL accept a call sign with a seat's setup only if the shared word lists make it, and SHALL send both seats the call signs by side whenever one is set, and to a seat when it joins or reconnects.

#### Scenario: A typed name
- **WHEN** a client sends a setup with a name the word lists do not make
- **THEN** the name is ignored and the seat has no call sign
