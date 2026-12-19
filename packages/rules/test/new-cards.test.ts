import { describe, expect, it } from 'vitest';
import { view } from '../src/index.ts';
import type { MatchState } from '../src/index.ts';
import { at, err, match, ok, place, turnOf, unit } from './helpers.ts';

function setup(cards: MatchState['hands'][0], side: 0 | 1 = 0): MatchState {
  const s = match();
  turnOf(s, side);
  s.hands[side] = cards;
  return s;
}

describe('Mine', () => {
  it('Is laid within 2 of a unit, shown only to its owner', () => {
    const s = setup(['mine']);
    place(s, [[unit(s, 0, 'guard'), at(5, 5)]]);
    expect(err(s, 0, { type: 'playCard', card: 'mine', at: at(8, 5) })).toBe('invalid_target');
    const t = ok(s, 0, { type: 'playCard', card: 'mine', at: at(6, 6) });
    expect(view(t, 0).mines).toEqual([at(6, 6)]);
    expect(view(t, 1).mines).toEqual([]);
    const theirs = view(t, 1).events.find((e) => e.type === 'cardPlayed' && e.card === 'mine');
    expect(theirs && 'target' in theirs ? theirs.target : undefined).toBeUndefined();
  });

  it('Stops the first enemy that steps on it and deals 1 damage', () => {
    const s = setup(['mine']);
    place(s, [[unit(s, 0, 'guard'), at(5, 5)], [unit(s, 1, 'runner'), at(9, 5)]]);
    let t = ok(s, 0, { type: 'playCard', card: 'mine', at: at(7, 5) });
    turnOf(t, 1);
    const r = unit(t, 1, 'runner');
    t = ok(t, 1, { type: 'move', unit: r.id, to: at(6, 4) });
    const after = t.units.find((u) => u.id === r.id);
    expect(after?.pos).toEqual(at(7, 5));
    expect(after?.hp).toBe(2);
    expect(t.mines).toEqual([]);
    expect(err(t, 1, { type: 'move', unit: r.id, to: at(7, 4) })).toBe('out_of_range');
  });
});

describe('Hook', () => {
  it('Pulls a seen enemy in a straight line to the tile next to the unit; a carrier drops the core', () => {
    const s = setup(['hook']);
    const g = unit(s, 0, 'guard');
    const e = unit(s, 1, 'runner');
    place(s, [[g, at(5, 5)], [e, at(8, 5)]]);
    e.carrying = true;
    s.cores[0] = { at: 'unit', unit: e.id };
    const t = ok(s, 0, { type: 'playCard', card: 'hook', unit: g.id, target: e.id });
    const pulled = t.units.find((u) => u.id === e.id);
    expect(pulled?.pos).toEqual(at(6, 5));
    expect(pulled?.carrying).toBe(false);
    expect(t.cores[0]).toEqual({ at: 'ground', pos: at(8, 5) });
  });

  it('Is refused off the line, too close, or with a unit in the way', () => {
    const s = setup(['hook']);
    const g = unit(s, 0, 'guard');
    const e = unit(s, 1, 'runner');
    place(s, [[g, at(5, 5)], [e, at(7, 6)]]);
    expect(err(s, 0, { type: 'playCard', card: 'hook', unit: g.id, target: e.id })).toBe('invalid_target');
    place(s, [[g, at(5, 5)], [e, at(6, 5)]]);
    expect(err(s, 0, { type: 'playCard', card: 'hook', unit: g.id, target: e.id })).toBe('invalid_target');
    place(s, [[g, at(5, 5)], [e, at(8, 5)], [unit(s, 0, 'scout'), at(7, 5)]]);
    expect(err(s, 0, { type: 'playCard', card: 'hook', unit: g.id, target: e.id })).toBe('blocked');
  });
});

describe('Swap', () => {
  it('Two own units within 5 trade places; the core travels with its carrier, never onto a base', () => {
    const s = setup(['swap']);
    const g = unit(s, 0, 'guard');
    const r = unit(s, 0, 'runner');
    place(s, [[g, at(3, 5)], [r, at(6, 7)]]);
    const t = ok(s, 0, { type: 'playCard', card: 'swap', unit: g.id, with: r.id });
    expect(t.units.find((u) => u.id === g.id)?.pos).toEqual(at(6, 7));
    expect(t.units.find((u) => u.id === r.id)?.pos).toEqual(at(3, 5));
    r.carrying = true;
    s.cores[1] = { at: 'unit', unit: r.id };
    const c = ok(s, 0, { type: 'playCard', card: 'swap', unit: r.id, with: g.id });
    expect(c.units.find((u) => u.id === r.id)?.pos).toEqual(at(3, 5));
    expect(c.cores[1]).toEqual({ at: 'unit', unit: r.id });
    place(s, [[g, at(1, 5)], [r, at(4, 5)]]);
    expect(err(s, 0, { type: 'playCard', card: 'swap', unit: r.id, with: g.id })).toBe('invalid_target');
  });
});
