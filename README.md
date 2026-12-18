# CoreHeist

A turn-based tactical capture the flag for two players. Each player leads a squad of three
through the fog of war, with a small deck of special cards, to steal the enemy core and bring it home.

This is the second attempt. The first one (`pixari/capture-the-flag`) built a platform around a game
that was not fun yet. This time the game comes first, and nothing grows until it passes a gate.

- [Vision and pillars](docs/vision.md)
- [Roadmap: phases and gates](docs/roadmap.md)
- [Working agreement](docs/working-agreement.md): how changes are made, read this before any change
- [Lessons from the first attempt](docs/lessons.md)
- [Decisions](docs/decisions.md) and the [parking lot](docs/parking-lot.md)
- The rules, as specs: [`openspec/specs`](openspec/specs)
- [Simulation reports](docs/simulation) and [playtesting](docs/playtest.md)

## Develop

```sh
pnpm install
pnpm check   # lint, type checks, tests
pnpm dev     # play against the bot at http://localhost:5173
pnpm sim --map alpha --n 400 --a strong --b role   # bot matches and health metrics
```

- `packages/rules`: the rules engine, pure and deterministic.
- `packages/sim`: bots that play from their side's view, the match runner, and the health metrics.
- `apps/client`: the local prototype in the browser (three.js), one person against the bot.
