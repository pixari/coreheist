# Lessons from the first attempt

`pixari/capture-the-flag`, 3–9 October 2026: 263 commits, about 53,000 lines of TypeScript, 70 specs, a 41-item roadmap.

| What happened | Rule now |
| --- | --- |
| Simulations showed 79% of matches ending in sudden death while accounts, rating, replays, blog, and mobile were being built | No platform before the core passes its gate |
| The new ruleset ("Phase B") stayed at the bottom of the queue, behind site and art | Rules come first |
| Metrics measured bots against bots, never people | Every gate after Phase 0 needs human play |
| Each new rule (stance, hold, passes, charge, patches, alert) added complexity without a fun test | A rule needs a pillar and a reason |
| At 100 commits a day, specs chased the code | One change at a time, closed before the next |

## What we keep

- Two squads, fog, a core to steal, mirrored maps checked by simulation.
- The server decides everything; each seat receives only what it may see.
- Rules as data, a pure `apply` / `view` core, simulation for balance.
