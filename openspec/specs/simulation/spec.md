# simulation Specification

## Purpose

Bots that play from their side's view, the match runner, the health metrics, and the simulation report.

## Requirements

### Requirement: Bots play from the view
A bot SHALL decide using only `view(state, side)` for its side and what it remembers of earlier views. It SHALL act only by submitting intents to the engine.

#### Scenario: No state access
- **WHEN** a bot is asked for its next intent
- **THEN** it receives a view and returns an intent, and is never given the match state

#### Scenario: Rejected intent
- **WHEN** the engine rejects a bot's intent
- **THEN** the bot is told the error and returns a different intent, and the runner counts the rejection

### Requirement: Reproducible runs
A simulation run SHALL be fully determined by its map, modifier, variant, number of matches, bots and seed.

#### Scenario: Same seed
- **WHEN** the same run is executed twice
- **THEN** both produce identical results

### Requirement: Health metrics
A run SHALL report: wins by capture, wins by elimination and draws as shares of matches; the starting side's win share among decided matches; each class's win share among decided matches of squads including it; the median turns per player of captures; rejected intents per match; and time per match.

#### Scenario: Report
- **WHEN** a run of 400 matches ends
- **THEN** the report lists each metric with its target range from the roadmap and marks those out of range

### Requirement: Phase 0 reproduced
The role bot on the shipped maps SHALL reproduce the Phase 0 reference within five points on captures, draws and the starting side's win share, before the Python simulator is deleted.

#### Scenario: Reference check
- **WHEN** 400 matches per map run with role bots, variant B, no modifier
- **THEN** the shares are within five points of the Phase 0 reference for that map, or the report explains the difference

### Requirement: A stronger bot
The simulator SHALL include a bot that plays better than the role bot by coordinating attacks, escorting the carrier, keeping the carrier away from known enemies and guarding its own pedestal.

#### Scenario: Stronger
- **WHEN** the stronger bot plays 400 matches against the role bot, each side starting half of them
- **THEN** it wins more than 55% of decided matches
