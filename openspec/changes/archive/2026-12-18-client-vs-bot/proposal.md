## Why

Phase 1's gate asks the owner to play ten matches against the bot and want to play again. Nothing is
playable yet: the rules and the bot exist only as libraries. This change puts them on a screen.

Pillars: all four, seen for the first time by a person; fog of war above all, since the screen must
show only what the side sees. Phase: 1, change 4 of 5.

## What Changes

- New app `apps/client` (Vite, TypeScript, three.js with the WebGPU renderer and its WebGL fallback).
- A start screen: map (alpha or bravo), squad (three classes, at most two the same), deck (eight of
  the twelve cards, at most two copies), or "random" for each. The bot gets a random squad and deck.
- The board in 3D with simple shapes: tiles, walls, slow ground, bases, pedestals, cores, units by
  class and side, decoys, smoke, barricades, fog over unseen tiles, last known enemy positions.
- Playing with clicks: select a unit, see where it can go (`moveOptions`), click to move, click an
  adjacent enemy to attack, click an ally to pass the core; cards from the hand with their targets;
  end turn; discard when the hand is over five.
- The bot (`strongBot`) plays its turn one intent at a time, slowly enough to follow.
- A log of what the human's side was told (its own events), and a result screen with "play again".
- Everything on screen comes from `view(state, humanSide)`.

## Capabilities

### New Capabilities

- `client`: the local prototype: setup, board, input, the bot's turn, the log, the end of a match.

### Modified Capabilities

None.

## Non-goals

- No server, no second human, no accounts, no saving matches.
- No art direction: shapes and colours only, to be replaced once the game is fun.
- No sound, no mobile layout beyond "it does not break", no tutorial beyond a short rules panel.
- No rule changes.

## Impact

New `apps/client`. Runtime dependency: `three`. Dev dependency: `vite`. `packages/sim` exports the
bot for the client (no change to its behaviour).
