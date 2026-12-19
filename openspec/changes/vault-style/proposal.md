## Why

The owner, 2026-12-19, after Phase 3: the game is liked and solid but still looks like a prototype,
and the phone layout and the accounts wait for the final look. Four styles were mocked on the same
scene (`/mnt/project-files/coreheist/art/`); the owner chose the **hybrid vault**: a realistic vault
at night (concrete, crates, consoles, lamp light) with the game's marks in holographic style, own side
blue and enemy orange. The owner also asked for the code to be well organised: the look must live
apart from the board logic.

## What Changes

- `render.ts` keeps only the board logic (layout, camera fit, tweens, picking, what to draw from the
  view). Every mesh, material and light comes from a `Theme` (`src/theme.ts`); the theme is
  `src/themes/vault.ts`. Geometries and materials are shared, so redrawing a turn no longer creates
  new GPU objects (the old overlay leaked them).
- The vault: concrete floor, darker concrete walls, wooden crates for high ground, wet striped slow
  ground, consoles with glowing screens on terminals, bases marked with the side's colour. One shadow
  light only; lamp and screen light are painted (additive pools), so the cost stays close to a plain
  scene and holds on a phone.
- Pieces: a figure per class (runner, scout with antenna, guard with shield), team-tinted, with a
  glowing visor, a ring and a pool of light in the team's colour at their feet. Cores glow.
- Marks (move, leap, attack, pass, target, goal, rings) are holographic: neon outline and fill.
- Fog: a dark veil. Night: darker, bluer, the lamps dimmer.
- Bloom (WebGPU render pipeline), weaker on small screens, with a smaller shadow map there.
- No rule changes; the HUD keeps its current layout (the final UI is a later change).

## Capabilities

### New Capabilities

### Modified Capabilities

- `client`: the board's look.

## Impact

`apps/client/src/render.ts`, new `apps/client/src/theme.ts` and `apps/client/src/themes/vault.ts`,
`style.css` (background colour), tests.
