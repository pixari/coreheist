## Purpose

How a match ends: capture, the turn limit, and the alarm variant.

## Requirements

### Requirement: Turn limit
A match SHALL last at most 16 turns per side. If no side has won after both sides have played 16 turns, the match SHALL end in a draw.

#### Scenario: Time out
- **WHEN** the second player ends their turn 16 and no side has won
- **THEN** the match ends in a draw

### Requirement: Alarm variant
The match SHALL be created with variant A (plain) or B (alarm); B SHALL be the default. In variant B, from each side's turn 9 on the enemy carrier SHALL be visible to that side wherever it is; a unit downed during or after its side's turn 10 SHALL NOT return; a side with no unit on the board and none due to return SHALL lose by elimination.

#### Scenario: Carrier revealed
- **WHEN** a side starts its turn 9 in variant B and the enemy carries its core out of sight
- **THEN** the side's view shows the carrier

#### Scenario: Elimination
- **WHEN** in variant B the last unit of a side is downed after its turn 10
- **THEN** the other side wins by elimination

### Requirement: Results are explicit
The end of a match SHALL record the winner (or draw), the reason (capture, elimination, draw, forfeit), and the turn.

#### Scenario: Recorded result
- **WHEN** a match ends by capture
- **THEN** the result names the winner, "capture", and the turn
