import { describe, expect, it } from 'vitest';
import { apply, moveOptions, view } from '../src/index.ts';
import type { Intent, MatchState } from '../src/index.ts';
import { match, place, turnOf, unit } from './helpers.ts';

const ok = (s: MatchState, intent: Intent): MatchState => {
  const r = apply(s, 0, intent);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

function setup(): MatchState {
  const s = match();
  turnOf(s, 0);
  return s;
}

describe('class moves', () => {
  it('a Runner slips past an enemy but cannot stop on it', () => {
    const s = setup();
    const runner = unit(s, 0, 'runner');
    const enemy = unit(s, 1, 'guard');
    place(s, [[runner, { x: 3, y: 8 }], [enemy, { x: 4, y: 8 }]]);
    const to = moveOptions(view(s, 0), runner.id).map((m) => m.to);
    expect(to).toContainEqual({ x: 5, y: 8 });
    expect(to).not.toContainEqual({ x: 4, y: 8 });
    const after = ok(s, { type: 'move', unit: runner.id, to: { x: 5, y: 8 } });
    expect(after.units.find((u) => u.id === runner.id)?.pos).toEqual({ x: 5, y: 8 });
    const scout = unit(s, 0, 'scout');
    place(s, [[scout, { x: 3, y: 8 }], [enemy, { x: 4, y: 8 }]]);
    expect(moveOptions(view(s, 0), scout.id).map((m) => m.to)).not.toContainEqual({ x: 5, y: 8 });
  });

  it('a Guardian shoves an adjacent enemy one tile, and a shoved carrier drops the core', () => {
    const s = setup();
    const guard = unit(s, 0, 'guard');
    const enemy = unit(s, 1, 'runner');
    place(s, [[guard, { x: 7, y: 8 }], [enemy, { x: 8, y: 8 }]]);
    enemy.carrying = true;
    s.cores[0] = { at: 'unit', unit: enemy.id };
    const after = ok(s, { type: 'shove', unit: guard.id, target: enemy.id });
    expect(after.units.find((u) => u.id === enemy.id)?.pos).toEqual({ x: 9, y: 8 });
    expect(after.cores[0]).toEqual({ at: 'ground', pos: { x: 8, y: 8 } });
    expect(apply(after, 0, { type: 'attack', unit: guard.id, target: enemy.id })).toMatchObject({ ok: false });
    const scout = unit(s, 0, 'scout');
    place(s, [[scout, { x: 7, y: 8 }], [enemy, { x: 8, y: 8 }]]);
    expect(apply(s, 0, { type: 'shove', unit: scout.id, target: enemy.id })).toEqual({ ok: false, error: 'wrong_class' });
  });

  it('a shove into something is refused', () => {
    const s = setup();
    const guard = unit(s, 0, 'guard');
    const enemy = unit(s, 1, 'runner');
    const other = unit(s, 1, 'scout');
    place(s, [[guard, { x: 7, y: 8 }], [enemy, { x: 8, y: 8 }], [other, { x: 9, y: 8 }]]);
    expect(apply(s, 0, { type: 'shove', unit: guard.id, target: enemy.id })).toEqual({ ok: false, error: 'occupied' });
  });

  it('a Scout marks an enemy it sees: the side hits it with surprise this turn', () => {
    const s = setup();
    const scout = unit(s, 0, 'scout');
    const guard = unit(s, 0, 'guard');
    const enemy = unit(s, 1, 'runner');
    place(s, [[scout, { x: 4, y: 8 }], [guard, { x: 7, y: 7 }], [enemy, { x: 8, y: 8 }]]);
    s.turn.seenAtStart = [scout.id, guard.id];
    let t = ok(s, { type: 'mark', unit: scout.id, target: enemy.id });
    expect(apply(t, 0, { type: 'mark', unit: scout.id, target: enemy.id })).toEqual({ ok: false, error: 'already_marked' });
    t = ok(t, { type: 'move', unit: scout.id, to: { x: 5, y: 8 } }); // marking is free
    t = ok(t, { type: 'move', unit: guard.id, to: { x: 7, y: 8 } });
    t = ok(t, { type: 'attack', unit: guard.id, target: enemy.id });
    expect(t.units.find((u) => u.id === enemy.id)?.hp).toBe(1); // 3 - (1 + 1)
  });
});
