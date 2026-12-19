import { describe, expect, it } from 'vitest';
import { key, seenTiles, view } from '../src/index.ts';
import type { MatchState } from '../src/index.ts';
import { at, match, ok, place, turnOf, unit } from './helpers.ts';

function endTurn(s: MatchState): MatchState {
  let t = s;
  const side = t.turn.side;
  while (t.turn.mustDiscard > 0) t = ok(t, side, { type: 'discard', card: t.hands[side][0] ?? 'sprint' });
  return ok(t, side, { type: 'endTurn' });
}

describe('night', () => {
  it('Every unit sees one tile less', () => {
    for (const modifier of ['none', 'night'] as const) {
      const s = match({ modifier });
      turnOf(s, 0);
      place(s, [[unit(s, 0, 'scout'), at(8, 5)]]);
      const far = modifier === 'night' ? 4 : 5;
      const seen = seenTiles(s, 0);
      expect(seen.has(key(at(8 + far, 5)))).toBe(true);
      expect(seen.has(key(at(9 + far, 5)))).toBe(false);
    }
  });

  it('An attacker is seen by the enemy, out of sight, until its own next turn', () => {
    const s = match({ modifier: 'night' });
    turnOf(s, 0);
    const r = unit(s, 0, 'runner');
    const g = unit(s, 1, 'guard');
    place(s, [[r, at(5, 5)], [g, at(6, 5)]]);
    let t = ok(s, 0, { type: 'attack', unit: r.id, target: g.id });
    // The target is taken away: nothing of side 1 is near the runner any more.
    const moved = t.units.find((u) => u.id === g.id);
    if (moved) moved.pos = at(16, 5);
    expect(view(t, 1).enemies.find((e) => e.id === r.id)?.exposed).toBe(true);
    expect(view(t, 0).units.find((u) => u.id === r.id)?.exposed).toBe(true);
    t = endTurn(t);
    expect(view(t, 1).enemies.some((e) => e.id === r.id)).toBe(true);
    t = endTurn(t);
    expect(view(t, 1).enemies.some((e) => e.id === r.id)).toBe(false);
  });

  it('In daylight an attack gives nothing away', () => {
    const s = match();
    turnOf(s, 0);
    const r = unit(s, 0, 'runner');
    const g = unit(s, 1, 'guard');
    place(s, [[r, at(5, 5)], [g, at(6, 5)]]);
    const t = ok(s, 0, { type: 'attack', unit: r.id, target: g.id });
    const moved = t.units.find((u) => u.id === g.id);
    if (moved) moved.pos = at(16, 5);
    expect(view(t, 1).enemies.some((e) => e.id === r.id)).toBe(false);
  });
});
