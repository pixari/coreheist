## Context

`@coreheist/rules` gives `createMatch`, `apply`, `view` and `moveOptions`; `@coreheist/sim` gives
`strongBot`. The client glues them to a browser.

## Decisions

### Three layers, two of them pure
1. `session.ts`: owns the match state, the human side, the bot, and a queue of intents. It exposes
   only `view()` for the human, `submit(intent)` and `botStep()`. No DOM, tested with Vitest.
2. `input.ts`: a small state machine from clicks on tiles and buttons to intents (selected unit,
   pending card and its target). Reads only the view. No DOM, tested with Vitest.
3. `render/` and `ui/`: three.js scene and HTML overlay, both drawn from the current view and the
   input state. They never read the match state.

The state lives in the session and never reaches the renderer, so a leak would need a change to the
session's API, which the tests pin down.

### The scene
An orthographic-looking perspective camera above the board, tilted. Tiles are flat boxes; walls are
tall boxes; slow ground is darker and lower. Units are simple solids by class (Runner: cone, Scout:
cylinder, Guardian: box) in the side's colour, with health pips. Unseen tiles are covered by a dark
translucent layer; last known positions are ghost outlines. Smoke is grey puffs, barricades are short
walls. Hover and selection use raycasting on tiles.

The scene is rebuilt from the view after each intent. A board has under 200 tiles, so this costs
nothing worth optimising now; moves are animated by tweening units whose id kept its position.

### The bot's turn
After the human ends the turn, the client calls `botStep()` every 350 ms until the turn returns to
the human or the match ends. The human sees what their side's view shows of it, nothing more.

### Renderer
`WebGPURenderer` from `three/webgpu`, which falls back to WebGL 2 where WebGPU is missing. This keeps
the path to the visuals discussed for later without a rewrite.

## What each player sees

Only the human's view. The bot's view is computed inside the session and passed to the bot; the UI
has no access to it. Enemy events reach the log only as the view's events (already filtered by
audience).

## Risks

- three.js WebGPU support moves fast; the version is pinned and the fallback tested in CI's headless
  Chromium by a smoke test that loads the page and plays a few clicks.
