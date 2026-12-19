## ADDED Requirements

### Requirement: Recorded matches replay
A recording SHALL hold the match setup and every accepted intent of both sides, in order. Replaying a recording with the rules of its build SHALL give the same states and the same result.

#### Scenario: Replay
- **WHEN** a finished match's recording is replayed
- **THEN** the replay ends with the recorded result

### Requirement: Every match is recorded
Every online match SHALL be recorded by the match server when it ends, or when its room closes unfinished. Every match against the bot SHALL be sent by the browser when it ends or when the player leaves it. Players SHALL see nothing of this.

#### Scenario: Abandoned online match
- **WHEN** both players leave an online match before it ends
- **THEN** the match is recorded with no result

### Requirement: Recordings are compact and private
Recordings SHALL be stored gzipped, one match per line, by day. Reading them SHALL need the notes token. A recording sent by a browser SHALL be marked verified only if replaying it gives its recorded result.

#### Scenario: Reading without the token
- **WHEN** someone requests the recordings without the token
- **THEN** the server answers 401
