import { describe, expect, it } from 'vitest';
import { apply, moveOptions, view } from '../src/index.ts';
import { OPEN, at, match, ok, place, turnOf, unit } from './helpers.ts';

function mapWith(edit: (rows: string[][]) => void): string[] {
  const rows = OPEN.map((r) => r.split(''));
  edit(rows);
  return rows.map((r) => r.join(''));
}

describe('move options', () => {
  it('lists only tiles the engine accepts, with the right cost', () => {
    const map = mapWith((r) => {
      r[3]![5] = '~'; r[7]![11] = '~';
      r[6]![4] = '#'; r[4]![12] = '#';
    });
    const s = match({ map });
    turnOf(s, 0);
    const sc = unit(s, 0, 'scout');
    const g = unit(s, 0, 'guard');
    place(s, [[sc, at(4, 4)], [g, at(5, 4)]]);
    const options = moveOptions(view(s, 0), sc.id);
    expect(options.length).toBeGreaterThan(10);
    expect(options.some((o) => o.to.x === 5 && o.to.y === 4)).toBe(false); // ally
    expect(options.some((o) => o.to.x === 4 && o.to.y === 6)).toBe(false); // wall
    for (const o of options) {
      const r = apply(s, 0, { type: 'move', unit: sc.id, to: o.to });
      expect(r.ok, JSON.stringify(o.to)).toBe(true);
      if (!r.ok) continue;
      expect(r.state.units.find((u) => u.id === sc.id)?.pos).toEqual(o.to);
      expect(r.state.turn.spent).toBe(o.cost);
      expect(o.path.at(-1)).toEqual(o.to);
    }
  });

  it('shrinks after part of the move is spent', () => {
    const s = match();
    turnOf(s, 0);
    const r = unit(s, 0, 'runner');
    place(s, [[r, at(3, 5)]]);
    expect(view(s, 0).units.find((u) => u.id === r.id)?.moveLeft).toBe(8);
    const s2 = ok(s, 0, { type: 'move', unit: r.id, to: at(5, 5) });
    const v = view(s2, 0);
    expect(v.units.find((u) => u.id === r.id)?.moveLeft).toBe(4);
    expect(Math.max(...moveOptions(v, r.id).map((o) => o.cost))).toBe(4);
  });

  it('is empty outside the own turn and for downed units', () => {
    const s = match();
    turnOf(s, 1);
    const sc = unit(s, 0, 'scout');
    expect(moveOptions(view(s, 0), sc.id)).toEqual([]);
    turnOf(s, 0);
    sc.pos = null;
    sc.returnsAt = 5;
    expect(moveOptions(view(s, 0), sc.id)).toEqual([]);
  });

  it('does not change when a hidden enemy is in reach', () => {
    const s = match();
    turnOf(s, 0);
    const r = unit(s, 0, 'runner');
    const enemy = unit(s, 1, 'guard');
    place(s, [[r, at(3, 5)]]);
    const before = moveOptions(view(s, 0), r.id);
    // Smoke hides the enemy standing three tiles away, inside the runner's reach.
    s.smoke.push({ side: 1, tiles: [at(5, 3), at(5, 4), at(5, 5), at(5, 6), at(5, 7)], until: 99 });
    const smoky = moveOptions(view(s, 0), r.id);
    enemy.pos = at(6, 5);
    expect(view(s, 0).enemies).toEqual([]);
    expect(moveOptions(view(s, 0), r.id)).toEqual(smoky);
    expect(smoky.some((o) => o.to.x === 6 && o.to.y === 5)).toBe(true);
    expect(before.length).toBe(smoky.length);
  });
});
