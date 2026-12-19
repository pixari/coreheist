# playtest Specification

## Purpose

The prototype online for the owner to play, with a quick note after a match and a way to read and archive those notes.

## Requirements

### Requirement: A note after every match
When a match ends, the client SHALL ask for a note: whether the person wants to play again, fun from 1 to 5, optional tags, and an optional sentence. Skipping the note SHALL be possible. During a match the person SHALL be able to leave a remark at any time.

#### Scenario: Note saved
- **WHEN** the person answers the note and confirms
- **THEN** the note is saved with the match record and the screen says where

### Requirement: Match records replay
Each saved note SHALL carry a record of the match: build, map, both squads and decks, seed, result, turns, and the person's accepted intents in order. Replaying the record SHALL reproduce the match.

#### Scenario: Replay
- **WHEN** a record is replayed in a new session
- **THEN** the match ends with the same result on the same turn

### Requirement: Notes stay private
Notes SHALL be stored on the game server when the client is served by it, in the hosted page's own database when available, otherwise in the browser's local storage, and nowhere else. Reading notes from the game server SHALL require a token.

#### Scenario: Local
- **WHEN** the client runs without the page database
- **THEN** notes are kept in local storage and the screen says so

#### Scenario: Server
- **WHEN** the client is served by the game server
- **THEN** notes are appended to its notes file, and listing them without the token is refused

### Requirement: Notes are archived, never deleted
The game server SHALL let the token holder move the current notes to an archive, so that later readings show only new notes. Archived notes SHALL stay readable with the token, and the server SHALL offer no way to delete a note.

#### Scenario: Notes read at a gate
- **WHEN** the token holder archives the notes after a gate and a new note arrives
- **THEN** the notes list shows only the new note, and the archived list still shows the earlier ones

### Requirement: Deployment from main
The repository SHALL build one container image that serves the client and the notes, and CI SHALL build it on every change.

#### Scenario: Image
- **WHEN** CI runs on a change
- **THEN** the image builds, or the change fails
