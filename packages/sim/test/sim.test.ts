import { view } from '@coreheist/rules';
import type { Intent, MatchView } from '@coreheist/rules';
import { describe, expect, it } from 'vitest';
import { metrics, playMatch, randomDeck, randomSquad, report, roleBot, run, strongBot, Random } from '../src/index.ts';
import type { Bot, MatchRecord } from '../src/index.ts';

const strip = (rs: MatchRecord[]) => rs.map(({ ms: _ms, ...r }) => r);

describe('runs', () => {
  it('are reproducible from the seed', () => {
    const opts = { map: 'alpha', matches: 6, seed: 5, bots: [roleBot, strongBot] as const, swapSeats: true };
    expect(strip(run(opts))).toEqual(strip(run(opts)));
  });

  it('end every match with few rejected intents and no forced turn ends', () => {
    const records = run({ map: 'bravo', matches: 20, seed: 9, bots: [strongBot, roleBot], swapSeats: true });
    const m = metrics(records);
    expect(m.matches).toBe(20);
    expect(m.forcedEnds).toBe(0);
    expect(m.rejectionsPerMatch).toBeLessThan(1);
  });
});

describe('bots', () => {
  it('receive exactly their side view, never the state', () => {
    const rng = new Random(3);
    const config = { seed: 11, map: 'alpha', squads: [randomSquad(rng), randomSquad(rng)] as const, decks: [randomDeck(rng), randomDeck(rng)] as const };
    const seen: MatchView[] = [];
    const spy = (inner: Bot): Bot => ({
      name: inner.name,
      next: (v: MatchView): Intent => {
        seen.push(v);
        return inner.next(v);
      },
      rejected: (e, i) => inner.rejected(e, i),
    });
    const { state } = playMatch(config, [spy(roleBot(1)), spy(roleBot(2))]);
    expect(state.result).not.toBeNull();
    expect(seen.length).toBeGreaterThan(20);
    const keys = Object.keys(view(state, 0)).sort();
    for (const v of seen) {
      expect(Object.keys(v).sort()).toEqual(keys);
      expect(v).not.toHaveProperty('rng');
      expect(v).not.toHaveProperty('decks');
    }
  });
});

describe('metrics', () => {
  const rec = (over: Partial<MatchRecord>): MatchRecord => ({
    winner: 0, reason: 'capture', first: 0, turns: 10, squads: [['runner', 'scout', 'guard'], ['scout', 'scout', 'guard']],
    decks: [[], []], bots: ['a', 'b'], intents: 100, rejections: 0, forcedEnds: 0, ms: 1,
    turnEnds: 32, spreadTurnEnds: 8, leaps: 1, terminalEnds: 2, ...over,
  });

  it('computes shares like Phase 0', () => {
    const m = metrics([
      rec({}),
      rec({ winner: 1, reason: 'elimination', first: 0, turns: 14 }),
      rec({ winner: null, reason: 'draw', turns: 16 }),
      rec({ winner: 1, first: 1, turns: 8 }),
    ]);
    expect(m.capture).toBe(0.5);
    expect(m.elimination).toBe(0.25);
    expect(m.draw).toBe(0.25);
    expect(m.firstWins).toBeCloseTo(2 / 3);
    expect(m.classWins.runner).toBeCloseTo(1 / 3);
    expect(m.classWins.guard).toBe(0.5);
    expect(m.medianTurnsOfCaptures).toBe(9);
    expect(m.botWins).toEqual({ a: 1 / 3, b: 2 / 3 });
    expect(report('t', m)).toContain('| Wins by capture | 50.0% | ≥ 50% | ok |');
  });
});
