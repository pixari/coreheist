import { describe, expect, it } from 'vitest';
import { apply, leapOptions, parseBoard, seenTiles, key, view } from '../src/index.ts';
import type { MatchState, Pos } from '../src/index.ts';
import { match, OPEN, place, turnOf, unit } from './helpers.ts';

/** OPEN with high ground at (5,2), a wall at (6,2), a terminal at (3,8), and their mirrors. */
function withHigh(): string[] {
  const rows = OPEN.map((r) => [...r]);
  const set = (x: number, y: number, c: string): void => {
    (rows[y] as string[])[x] = c;
    (rows[10 - y] as string[])[16 - x] = c;
  };
  set(5, 2, '^');
  set(6, 2, '#');
  set(3, 8, 'T');
  return rows.map((r) => r.join(''));
}

function setup(): MatchState {
  const s = match({ map: withHigh() });
  turnOf(s, 0);
  return s;
}

const ok = (s: MatchState, intent: Parameters<typeof apply>[2]): MatchState => {
  const r = apply(s, 0, intent);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

describe('high ground and terminals', () => {
  it('climbing costs as much as slow ground', () => {
    const s = setup();
    const scout = unit(s, 0, 'scout');
    place(s, [[scout, { x: 5, y: 3 }]]);
    const after = ok(s, { type: 'move', unit: scout.id, to: { x: 5, y: 2 } });
    expect(view(after, 0).units.find((u) => u.id === scout.id)?.moveLeft).toBe(2);
  });

  it('sees farther and over walls from high ground, and is seen over walls', () => {
    const s = setup();
    const scout = unit(s, 0, 'scout');
    const enemy = unit(s, 1, 'guard');
    place(s, [[scout, { x: 5, y: 2 }], [enemy, { x: 8, y: 2 }]]);
    expect(seenTiles(s, 0).has(key({ x: 8, y: 2 }))).toBe(true);
    expect(seenTiles(s, 0).has(key({ x: 12, y: 2 }))).toBe(true); // sight 5 + 2
    expect(seenTiles(s, 1).has(key({ x: 5, y: 2 }))).toBe(true); // guard sight 3, over the wall
    place(s, [[scout, { x: 4, y: 2 }], [enemy, { x: 8, y: 2 }]]);
    expect(seenTiles(s, 0).has(key({ x: 8, y: 2 }))).toBe(false); // on the ground the wall blocks
  });

  it('leaps down next to an enemy and strikes by surprise', () => {
    const s = setup();
    const guard = unit(s, 0, 'guard');
    const enemy = unit(s, 1, 'runner');
    place(s, [[guard, { x: 5, y: 2 }], [enemy, { x: 6, y: 4 }]]);
    s.turn.seenAtStart = [guard.id];
    const spots = leapOptions(view(s, 0), guard.id);
    expect(spots).toContainEqual({ x: 5, y: 4 });
    expect(spots).not.toContainEqual({ x: 6, y: 2 }); // wall
    expect(spots).not.toContainEqual({ x: 6, y: 4 }); // taken
    let t = ok(s, { type: 'leap', unit: guard.id, to: { x: 5, y: 4 } });
    expect(view(t, 0).units.find((u) => u.id === guard.id)?.moveLeft).toBe(0);
    t = ok(t, { type: 'attack', unit: guard.id, target: enemy.id });
    expect(t.units.find((u) => u.id === enemy.id)?.hp).toBe(1); // 3 - (1 + surprise 1)
  });

  it('refuses a leap after moving, onto high ground, or too far', () => {
    const s = setup();
    const guard = unit(s, 0, 'guard');
    place(s, [[guard, { x: 5, y: 3 }]]);
    const up = ok(s, { type: 'move', unit: guard.id, to: { x: 5, y: 2 } });
    expect(apply(up, 0, { type: 'leap', unit: guard.id, to: { x: 5, y: 4 } })).toEqual({ ok: false, error: 'cannot_leap' });
    place(s, [[guard, { x: 5, y: 2 }]]);
    const far: Pos = { x: 5, y: 5 };
    expect(apply(s, 0, { type: 'leap', unit: guard.id, to: far })).toEqual({ ok: false, error: 'out_of_range' });
    expect(apply(s, 0, { type: 'leap', unit: unit(s, 0, 'runner').id, to: { x: 1, y: 1 } })).toMatchObject({ ok: false });
  });

  it('a unit on a terminal draws a card at the end of its turn', () => {
    const s = setup();
    const runner = unit(s, 0, 'runner');
    place(s, [[runner, { x: 3, y: 8 }]]);
    const before = s.hands[0].length;
    const after = ok(s, { type: 'endTurn' });
    expect(after.hands[0].length).toBe(before + 1);
    const plain = setup();
    place(plain, [[unit(plain, 0, 'runner'), { x: 3, y: 7 }]]);
    expect(ok(plain, { type: 'endTurn' }).hands[0].length).toBe(plain.hands[0].length);
  });

  it('rejects an unmirrored terminal', () => {
    const rows = OPEN.map((r) => [...r]);
    (rows[8] as string[])[3] = 'T';
    expect(() => parseBoard(rows.map((r) => r.join('')))).toThrow(/mirrored/);
  });
});
