## ADDED Requirements

### Requirement: High ground
Entering a high-ground tile SHALL cost as much as entering slow ground. High ground is otherwise walkable like open ground.

#### Scenario: Climbing
- **WHEN** a Scout (move 3) climbs onto high ground next to it
- **THEN** it has spent two of its three steps

### Requirement: Leap
A unit that starts its activation on high ground and has not moved in it MAY leap instead of moving: it lands on a free tile that is not high ground, not a wall, and at most 2 steps away, whatever lies in between. After a leap the unit SHALL NOT move again in that activation, and its next attack in that activation SHALL count as a surprise.

#### Scenario: Ambush from above
- **WHEN** a Guard on high ground leaps two tiles down next to an enemy Runner and attacks it
- **THEN** the attack deals the Guard's damage plus the surprise bonus

#### Scenario: Leap after moving
- **WHEN** a unit moved onto high ground in this activation and tries to leap
- **THEN** the leap is rejected
