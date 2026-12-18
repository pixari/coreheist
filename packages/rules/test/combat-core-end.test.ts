import { describe, expect, it } from 'vitest';
import { view } from '../src/index.ts';
import type { MatchState } from '../src/index.ts';
import { at, err, match, ok, place, turnOf, unit } from './helpers.ts';

const endTurns = (s: MatchState, n: number): MatchState => {
  let t = s;
  for (let i = 0; i < n; i++) {
    const side = t.turn.side;
    while (t.turn.mustDiscard > 0) t = ok(t, side, { type: 'discard', card: t.hands[side][0]! });
    t = ok(t, side, { type: 'endTurn' });
  }
  return t;
};

describe('combat', () => {
  it('deals fixed damage to an adjacent enemy, with surprise when unseen at the start of the turn', () => {
    const s = match();
    turnOf(s, 0);
    const r = unit(s, 0, 'runner');
    const e = unit(s, 1, 'scout');
    place(s, [[r, at(5, 5)], [e, at(6, 5)]]);
    s.turn.seenAtStart = [r.id];
    let t = ok(s, 0, { type: 'attack', unit: r.id, target: e.id });
    expect(t.units.find((u) => u.id === e.id)!.hp).toBe(2);
    s.turn.seenAtStart = [];
    t = ok(s, 0, { type: 'attack', unit: r.id, target: e.id });
    expect(t.units.find((u) => u.id === e.id)!.hp).toBe(1);
  });

  it('rejects a diagonal target', () => {
    const s = match();
    turnOf(s, 0);
    const r = unit(s, 0, 'runner');
    const e = unit(s, 1, 'scout');
    place(s, [[r, at(5, 5)], [e, at(6, 6)]]);
    expect(err(s, 0, { type: 'attack', unit: r.id, target: e.id })).toBe('invalid_target');
  });

  it('downs a unit at 0, drops the core, and brings it back two own turns later', () => {
    let s = match();
    turnOf(s, 0, 5);
    s.turnNumber[1] = 5;
    const r = unit(s, 0, 'runner');
    const e = unit(s, 1, 'scout');
    place(s, [[r, at(5, 5)], [e, at(6, 5)]]);
    e.hp = 1;
    e.carrying = true;
    s.cores[0] = { at: 'unit', unit: e.id };
    s = ok(s, 0, { type: 'attack', unit: r.id, target: e.id });
    const down = s.units.find((u) => u.id === e.id)!;
    expect(down.pos).toBeNull();
    expect(down.returnsAt).toBe(7);
    expect(s.cores[0]).toEqual({ at: 'ground', pos: at(6, 5) });
    s = endTurns(s, 1); // side 1, turn 6: absent
    expect(s.units.find((u) => u.id === e.id)!.pos).toBeNull();
    s = endTurns(s, 2); // side 1, turn 7: back
    expect(s.units.find((u) => u.id === e.id)!.pos).not.toBeNull();
  });
});

describe('core', () => {
  it('puts the pedestal 6 tiles in from the edge on the middle row', () => {
    const s = match();
    expect(s.board.pedestals[0]).toEqual(at(6, 5));
    expect(s.board.pedestals[1]).toEqual(at(10, 5));
  });

  it('takes the core on the way and tells both sides, without a position', () => {
    const s = match();
    turnOf(s, 0);
    const r = unit(s, 0, 'runner');
    place(s, [[r, at(10, 3)]]);
    const t = ok(s, 0, { type: 'move', unit: r.id, to: at(10, 6) });
    expect(t.cores[1]).toEqual({ at: 'unit', unit: r.id });
    expect(view(t, 1).cores[1]).toEqual({ at: 'carried' });
    expect(view(t, 1).events.some((e) => e.type === 'coreTaken')).toBe(true);
  });

  it('recovers its own dropped core', () => {
    const s = match();
    turnOf(s, 0);
    const g = unit(s, 0, 'guard');
    place(s, [[g, at(3, 3)]]);
    s.cores[0] = { at: 'ground', pos: at(4, 3) };
    const t = ok(s, 0, { type: 'move', unit: g.id, to: at(5, 3) });
    expect(t.cores[0]).toEqual({ at: 'pedestal' });
  });

  it('passes the core to an adjacent ally', () => {
    const s = match();
    turnOf(s, 0);
    const r = unit(s, 0, 'runner');
    const g = unit(s, 0, 'guard');
    place(s, [[r, at(8, 2)], [g, at(8, 3)]]);
    r.carrying = true;
    s.cores[1] = { at: 'unit', unit: r.id };
    const t = ok(s, 0, { type: 'passCore', unit: r.id, to: g.id });
    expect(t.cores[1]).toEqual({ at: 'unit', unit: g.id });
    expect(err(t, 0, { type: 'move', unit: r.id, to: at(8, 1) })).toBe('already_acted');
  });

  it('wins by capture when the carrier steps onto its base', () => {
    const s = match();
    turnOf(s, 0);
    const r = unit(s, 0, 'runner');
    place(s, [[r, at(3, 5)]]);
    r.carrying = true;
    s.cores[1] = { at: 'unit', unit: r.id };
    const t = ok(s, 0, { type: 'move', unit: r.id, to: at(1, 5) });
    expect(t.result).toMatchObject({ winner: 0, reason: 'capture' });
  });

  it('shows a dropped core to both sides wherever it lies', () => {
    const s = match();
    s.cores[1] = { at: 'ground', pos: at(8, 10) };
    expect(view(s, 0).cores[1]).toEqual({ at: 'ground', pos: at(8, 10) });
  });
});

describe('match-end', () => {
  it('ends in a draw after 16 turns each', () => {
    const s = endTurns(match({ variant: 'A' }), 32);
    expect(s.result).toMatchObject({ winner: null, reason: 'draw' });
  });

  it('reveals the enemy carrier from turn 9 in variant B', () => {
    const s = match();
    turnOf(s, 0, 9);
    const g = unit(s, 0, 'guard');
    const e = unit(s, 1, 'runner');
    place(s, [[g, at(1, 1)], [e, at(14, 9)]]);
    e.carrying = true;
    s.cores[0] = { at: 'unit', unit: e.id };
    expect(view(s, 0).enemies.map((x) => x.id)).toContain(e.id);
    s.turnNumber[0] = 8;
    expect(view(s, 0).enemies.map((x) => x.id)).not.toContain(e.id);
  });

  it('eliminates a side that loses its last unit after turn 10 in variant B', () => {
    const s = match();
    turnOf(s, 0, 11);
    s.turnNumber[1] = 11;
    const r = unit(s, 0, 'runner');
    const e = unit(s, 1, 'scout');
    place(s, [[r, at(5, 5)], [e, at(6, 5)]]);
    for (const u of s.units) if (u.side === 1 && u.id !== e.id) { u.pos = null; u.returnsAt = -1; }
    e.hp = 1;
    const t = ok(s, 0, { type: 'attack', unit: r.id, target: e.id });
    expect(t.result).toMatchObject({ winner: 0, reason: 'elimination' });
  });
});
