## Context

The board is drawn by `BoardScene` (what goes where) through a `Theme` (how it looks). About 200 tiles
were separate objects, so detail was expensive on a phone.

## What each player sees

Everything comes from `MatchView`: positions, `seen`, and the `events` addressed to that side. An
effect is played only for an event in the person's own list, at a place that the view or the event
gives. An enemy that walks out of sight fades where it was last drawn. Nothing hints at hidden units,
hidden mines or the other hand.

## Decisions

- **One mesh for the static board.** `vault/builder.ts` merges the whole map into one geometry; colour,
  roughness, metalness and glow travel as vertex attributes. Detail then costs triangles, not draw calls.
- **Light baked on the CPU once per map.** `vault/lightmap.ts` (pure, tested) computes lamps, consoles and
  bases with shadows from walls, plus contact shade. One directional light still casts live shadows.
- **Fog as a texture.** One texel per tile, eased over time, read by every board material. It replaces
  a veil object per tile and gives the seen area a clean outline.
- **Rigid skinned figures.** An operative is one mesh on a small skeleton; poses are pure functions of
  time (`vault/poses.ts`), so there are no animation files.
- **Events drive effects.** `moments.ts` (pure, tested) turns the new events of a view into a timed
  list; the scene plays it. An action waits for the walk before it.
- **Quality follows the device.** The scene measures its frames and lowers the resolution, then the glow.

## Risks

- Too much glow hides the state of the game: marks and health always draw above effects, and effects
  last under a second.
- Slow phones: draw calls and triangles have a budget checked in review; quality steps down by itself.
