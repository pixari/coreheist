import { describe, expect, it } from 'vitest';
import { crosses } from '../src/board.ts';
import { parseBoard, view } from '../src/index.ts';
import { OPEN, at, err, match, ok, place, turnOf, unit } from './helpers.ts';

describe('maps', () => {
  it('rejects a map that is not mirrored', () => {
    const rows = [...OPEN];
    rows[0] = '#................';
    expect(() => parseBoard(rows)).toThrow(/mirrored/);
  });

  it('rejects a map with two routes only', () => {
    const rows = OPEN.map((r) => r.split(''));
    for (let y = 0; y < 11; y++) if (y !== 4 && y !== 6) { rows[y]![3] = '#'; rows[y]![13] = '#'; }
    expect(() => parseBoard(rows.map((r) => r.join('')))).toThrow(/three/);
  });

  it('sets the lane on the middle row with the Lane modifier', () => {
    expect(parseBoard(OPEN, 'lane').lane).toHaveLength(17);
  });
});

describe('movement', () => {
  it('charges 2 for a slow tile', () => {
    const rows = OPEN.map((r) => r.split(''));
    rows[2]![5] = '~'; rows[2]![6] = '~'; rows[8]![11] = '~'; rows[8]![10] = '~';
    const s = match({ map: rows.map((r) => r.join('')) });
    turnOf(s, 0);
    const sc = unit(s, 0, 'scout');
    place(s, [[sc, at(4, 2)]]);
    // Fence the slow tiles in, so the only way along row 2 crosses them.
    s.barricades.push({ side: 1, tiles: [at(5, 1), at(6, 1), at(5, 3), at(6, 3)], until: 99 });
    expect(err(s, 0, { type: 'move', unit: sc.id, to: at(7, 2) })).toBe('out_of_range');
  });

  it('goes around a diagonal', () => {
    const s = match();
    turnOf(s, 0);
    const g = unit(s, 0, 'guard');
    place(s, [[g, at(4, 2)]]);
    const t = ok(s, 0, { type: 'move', unit: g.id, to: at(5, 3) });
    expect(t.turn.spent).toBe(4);
  });

  it('passes through an ally but not an enemy, and stops before a hidden one (a Runner slips past)', () => {
    const s = match();
    turnOf(s, 0);
    const r = unit(s, 0, 'scout');
    s.turn.sprint = [r.id];
    const a = unit(s, 0, 'guard');
    const e = unit(s, 1, 'guard');
    place(s, [[r, at(2, 2)], [a, at(3, 2)], [e, at(5, 2)]]);
    // The enemy guard is silenced and two tiles away: unseen.
    e.silentUntil = 99;
    const t = ok(s, 0, { type: 'move', unit: r.id, to: at(6, 2) });
    const moved = t.units.find((u) => u.id === r.id)!;
    expect(moved.pos).toEqual(at(4, 2));
    expect(t.events.some((x) => x.event.type === 'bumped')).toBe(true);
    expect(view(t, 0).enemies.map((x) => x.id)).toContain(e.id);
    const runner = unit(s, 0, 'runner');
    place(s, [[runner, at(2, 2)], [a, at(3, 2)], [e, at(5, 2)]]);
    const slipped = ok(s, 0, { type: 'move', unit: runner.id, to: at(6, 2) });
    expect(slipped.units.find((u) => u.id === runner.id)!.pos).toEqual(at(6, 2));
  });

  it('slows a Scout carrying the core but not a Runner', () => {
    const s = match();
    turnOf(s, 0);
    const sc = unit(s, 0, 'scout');
    const r = unit(s, 0, 'runner');
    sc.carrying = true;
    r.carrying = true;
    place(s, [[sc, at(4, 1)], [r, at(4, 9)]]);
    expect(err(s, 0, { type: 'move', unit: sc.id, to: at(7, 1) })).toBe('out_of_range');
    expect(() => ok(s, 0, { type: 'move', unit: r.id, to: at(8, 9) })).not.toThrow();
  });
});

describe('vision', () => {
  it('does not see behind a wall', () => {
    const rows = OPEN.map((r) => r.split(''));
    rows[2]![5] = '#'; rows[8]![11] = '#';
    const s = match({ map: rows.map((r) => r.join('')) });
    turnOf(s, 0);
    const sc = unit(s, 0, 'scout');
    const e = unit(s, 1, 'runner');
    place(s, [[sc, at(4, 2)], [e, at(6, 2)]]);
    expect(view(s, 0).enemies).toHaveLength(0);
    e.pos = at(6, 4); // the line only touches the wall's corner
    expect(view(s, 0).enemies).toHaveLength(1);
  });

  it('is not blocked by a segment that only grazes a corner', () => {
    expect(crosses(at(0, 0), at(2, 2), at(1, 0))).toBe(false);
    expect(crosses(at(0, 0), at(2, 2), at(1, 1))).toBe(true);
    expect(crosses(at(0, 0), at(3, 1), at(1, 0))).toBe(true);
  });

  it('shares sight within a side', () => {
    const s = match();
    turnOf(s, 0);
    const sc = unit(s, 0, 'scout');
    const g = unit(s, 0, 'guard');
    const e = unit(s, 1, 'runner');
    place(s, [[sc, at(4, 4)], [g, at(8, 3)], [e, at(8, 4)]]);
    e.pos = at(7, 6); // 5 from the scout, 4 from the guard: seen by the scout only
    const t = ok(s, 0, { type: 'move', unit: g.id, to: at(7, 4) });
    expect(err(t, 0, { type: 'attack', unit: g.id, target: e.id })).toBe('invalid_target'); // seen, but not adjacent
    expect(view(t, 0).enemies.map((x) => x.id)).toContain(e.id);
  });

  it('holds no trace of an unseen enemy', () => {
    const s = match();
    turnOf(s, 0);
    const g = unit(s, 0, 'guard');
    const e = unit(s, 1, 'runner');
    place(s, [[g, at(2, 5)], [e, at(12, 5)]]);
    expect(JSON.stringify(view(s, 0))).not.toContain(e.id);
  });

  it('keeps a last known marker when an enemy leaves sight', () => {
    let s = match();
    turnOf(s, 0);
    const g = unit(s, 0, 'guard');
    const e = unit(s, 1, 'runner');
    place(s, [[g, at(4, 3)], [e, at(7, 3)]]);
    s.lastKnown[0][e.id] = at(7, 3);
    s = ok(s, 0, { type: 'move', unit: g.id, to: at(2, 2) });
    expect(view(s, 0).enemies).toHaveLength(0);
    expect(view(s, 0).lastKnown[e.id]).toEqual(at(7, 3));
  });

  it('sees one less with Thick fog', () => {
    const s = match({ modifier: 'thickFog' });
    turnOf(s, 0);
    const sc = unit(s, 0, 'scout');
    const e = unit(s, 1, 'runner');
    place(s, [[sc, at(3, 5)], [e, at(8, 5)]]);
    expect(view(s, 0).enemies).toHaveLength(0);
    e.pos = at(7, 5);
    expect(view(s, 0).enemies).toHaveLength(1);
  });
});
