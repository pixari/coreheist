import { describe, expect, it } from 'vitest';
import { apply, attackForecast, threatTiles, view } from '../src/index.ts';
import type { MatchState } from '../src/index.ts';
import { match, place, turnOf, unit } from './helpers.ts';

function duel(): { s: MatchState; attacker: string; target: string } {
  const s = match();
  turnOf(s, 0);
  const a = unit(s, 0, 'guard');
  const t = unit(s, 1, 'guard');
  place(s, [[a, { x: 7, y: 8 }], [t, { x: 8, y: 8 }]]);
  return { s, attacker: a.id, target: t.id };
}

/** The damage the engine really deals, from the attack's event. */
function dealt(s: MatchState, attacker: string, target: string): number {
  const r = apply(s, 0, { type: 'attack', unit: attacker, target });
  if (!r.ok) throw new Error(r.error);
  const e = r.events.map((x) => x.event).find((x) => x.type === 'attacked');
  if (e?.type !== 'attacked') throw new Error('no attack event');
  return e.damage;
}

describe('attack forecast', () => {
  it('matches the engine for a seen attacker, a hidden one, an aimed one and a marked target', () => {
    const cases: ((s: MatchState, a: string, t: string) => void)[] = [
      (s, a) => { s.turn.seenAtStart = [a]; },
      (s) => { s.turn.seenAtStart = []; },
      (s, a) => { s.turn.seenAtStart = [a]; s.turn.aim = [a]; },
      (s, a, t) => { s.turn.seenAtStart = [a]; s.turn.marked = [t]; },
    ];
    for (const set of cases) {
      const { s, attacker, target } = duel();
      set(s, attacker, target);
      s.turn.attacksLeft = 1;
      const f = attackForecast(view(s, 0), attacker, target);
      expect(f).not.toBeNull();
      expect(dealt(s, attacker, target)).toBe(f?.damage);
    }
  });

  it('says how much health is left, and counts a leap as a surprise', () => {
    const { s, attacker, target } = duel();
    s.turn.seenAtStart = [attacker];
    expect(attackForecast(view(s, 0), attacker, target)).toEqual({ damage: 1, surprise: false, aimed: false, hpLeft: 4 });
    expect(attackForecast(view(s, 0), attacker, target, true)?.damage).toBe(2);
  });

  it('is null for an enemy the side does not see', () => {
    const { s, attacker } = duel();
    expect(attackForecast(view(s, 0), attacker, 'nobody')).toBeNull();
  });
});

describe('threat tiles', () => {
  it('cover where a seen enemy can strike next turn, and nothing far away', () => {
    const s = match();
    turnOf(s, 0);
    const a = unit(s, 0, 'scout');
    const e = unit(s, 1, 'guard');
    place(s, [[a, { x: 5, y: 8 }], [e, { x: 8, y: 8 }]]);
    const threat = threatTiles(view(s, 0));
    // A Guardian moves 3, then hits the next tile: 4 steps in a straight line.
    expect(threat).toContainEqual({ x: 4, y: 8 });
    expect(threat).not.toContainEqual({ x: 3, y: 8 });
    expect(threat).toContainEqual({ x: 8, y: 8 });
  });

  it('is empty when no enemy is seen', () => {
    const s = match();
    turnOf(s, 0);
    place(s, [[unit(s, 0, 'scout'), { x: 2, y: 2 }]]);
    expect(threatTiles(view(s, 0))).toEqual([]);
  });
});
