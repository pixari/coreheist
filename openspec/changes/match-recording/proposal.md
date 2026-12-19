## Why

The owner, 2026-12-19: record every match as data, compact, so that later we can compute statistics,
see how people play, and offer replays and self-analysis to players. Nothing visible to players now.

Pillars: the game learns from its players; replays are possible because the rules are deterministic.
Phase: 3 (depth), groundwork.

## What Changes

- `Recorder` and `replayRecording` in `packages/rules`: a recording is the match config plus every
  accepted intent of both sides; replaying it rebuilds every state.
- Match server records each online match (at the end, or when the room closes unfinished) through a
  sink; `fileSink` appends one gzipped JSON line per match to `<dir>/<day>.ndjson.gz`.
- The browser sends each match against the bot to `POST /api/matches`; the server replays it to mark
  it `verified`.
- With the notes token: `GET /api/matches` lists days, `GET /api/matches?day=` downloads one.
- About 1 KB per match gzipped (6.5 KB of JSON, 122 moves on average in a simulated sample).

## Capabilities

### New Capabilities

- `recording`: what a recorded match holds, when it is recorded, where it is kept.

### Modified Capabilities

## Impact

`packages/rules` (recording), `packages/server` (host, room, recordings), `apps/client` (session,
recordings, serve.ts), docs/playtest.md. Needs the persistent `/data` volume on the server.
