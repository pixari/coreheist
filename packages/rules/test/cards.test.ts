import { describe, expect, it } from 'vitest';
import { view } from '../src/index.ts';
import type { MatchState } from '../src/index.ts';
import { at, err, match, ok, place, turnOf, unit } from './helpers.ts';

function setup(cards: MatchState['hands'][0]): MatchState {
  const s = match();
  turnOf(s, 0);
  s.hands[0] = cards;
  return s;
}

describe('cards', () => {
  it('Sprint gives +2 move this turn', () => {
    const s = setup(['sprint']);
    const sc = unit(s, 0, 'scout');
    place(s, [[sc, at(3, 2)]]);
    const t = ok(s, 0, { type: 'playCard', card: 'sprint', unit: sc.id });
    expect(() => ok(t, 0, { type: 'move', unit: sc.id, to: at(8, 2) })).not.toThrow();
    expect(err(s, 0, { type: 'move', unit: sc.id, to: at(8, 2) })).toBe('out_of_range');
  });

  it('Throw hands the core along a clear line, and is rejected through a wall', () => {
    const s = setup(['throw']);
    const r = unit(s, 0, 'runner');
    const g = unit(s, 0, 'guard');
    place(s, [[r, at(8, 2)], [g, at(5, 2)]]);
    r.carrying = true;
    s.cores[1] = { at: 'unit', unit: r.id };
    const t = ok(s, 0, { type: 'playCard', card: 'throw', unit: r.id, to: g.id });
    expect(t.cores[1]).toEqual({ at: 'unit', unit: g.id });
    s.barricades.push({ side: 1, tiles: [at(6, 2)], until: 99 });
    expect(err(s, 0, { type: 'playCard', card: 'throw', unit: r.id, to: g.id })).toBe('blocked');
    expect(s.hands[0]).toEqual(['throw']);
  });

  it('Quick return brings a downed unit back at once', () => {
    const s = setup(['quickReturn']);
    const g = unit(s, 0, 'guard');
    g.pos = null;
    g.returnsAt = 5;
    const t = ok(s, 0, { type: 'playCard', card: 'quickReturn', unit: g.id });
    expect(t.units.find((u) => u.id === g.id)!.pos).not.toBeNull();
  });

  it('Scan shows a 5 × 5 area this turn', () => {
    const s = setup(['scan']);
    const e = unit(s, 1, 'runner');
    place(s, [[e, at(12, 7)]]);
    const t = ok(s, 0, { type: 'playCard', card: 'scan', at: at(12, 6) });
    expect(view(t, 0).enemies.map((x) => x.id)).toContain(e.id);
  });

  it('Decoy looks like a unit of the chosen class and vanishes next to an enemy', () => {
    const s = setup(['decoy']);
    const g = unit(s, 0, 'guard');
    const e = unit(s, 1, 'scout');
    place(s, [[g, at(6, 2)], [e, at(13, 2)]]);
    let t = ok(s, 0, { type: 'playCard', card: 'decoy', at: at(9, 2), looksLike: 'runner' });
    const seen = view(t, 1).enemies;
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ cls: 'runner', hp: 3, carrying: false });
    t = ok(t, 0, { type: 'endTurn' });
    t = ok(t, 1, { type: 'move', unit: e.id, to: at(10, 2) });
    expect(t.decoys).toHaveLength(0);
  });

  it('Decoy is refused next to an enemy the side sees, but not next to a hidden one', () => {
    const s = setup(['decoy']);
    const g = unit(s, 0, 'guard');
    const e = unit(s, 1, 'scout');
    place(s, [[g, at(6, 2)], [e, at(8, 3)]]);
    expect(err(s, 0, { type: 'playCard', card: 'decoy', at: at(8, 2), looksLike: 'runner' })).toBe('enemy_adjacent');
    // Hidden neighbour: placed, nothing revealed; it vanishes when that enemy moves.
    place(s, [[g, at(6, 2)], [e, at(10, 2)]]);
    expect(view(s, 0).enemies).toHaveLength(0);
    let t = ok(s, 0, { type: 'playCard', card: 'decoy', at: at(9, 2), looksLike: 'scout' });
    expect(t.decoys).toHaveLength(1);
    expect(view(t, 0).events.some((x) => x.type === 'decoyVanished')).toBe(false);
    t = ok(t, 0, { type: 'endTurn' });
    t = ok(t, 1, { type: 'move', unit: e.id, to: at(9, 1) });
    expect(t.decoys).toHaveLength(0);
  });

  it('Silence hides a unit except from adjacent enemies', () => {
    const s = setup(['silence']);
    const r = unit(s, 0, 'runner');
    const e = unit(s, 1, 'guard');
    place(s, [[r, at(6, 2)], [e, at(8, 2)]]);
    const t = ok(s, 0, { type: 'playCard', card: 'silence', unit: r.id });
    expect(view(t, 1).enemies).toHaveLength(0);
  });

  it('Smoke blocks sight through it', () => {
    const s = setup(['smoke']);
    const sc = unit(s, 0, 'scout');
    const e = unit(s, 1, 'scout');
    place(s, [[sc, at(4, 2)], [e, at(8, 2)]]);
    expect(view(s, 1).enemies).toHaveLength(1);
    const t = ok(s, 0, { type: 'playCard', card: 'smoke', at: at(6, 2) });
    expect(view(t, 1).enemies).toHaveLength(0);
  });

  it('Barricade blocks movement and sight until the next turn', () => {
    const s = setup(['barricade']);
    const g = unit(s, 0, 'guard');
    place(s, [[g, at(4, 2)]]);
    const t = ok(s, 0, { type: 'playCard', card: 'barricade', at: at(5, 2) });
    expect(err(t, 0, { type: 'move', unit: g.id, to: at(5, 2) })).toBe('blocked');
  });

  it('Aim adds 1 to the next attack', () => {
    const s = setup(['aim']);
    const r = unit(s, 0, 'runner');
    const e = unit(s, 1, 'guard');
    place(s, [[r, at(5, 5)], [e, at(6, 5)]]);
    s.turn.seenAtStart = [r.id];
    let t = ok(s, 0, { type: 'playCard', card: 'aim', unit: r.id });
    t = ok(t, 0, { type: 'attack', unit: r.id, target: e.id });
    expect(t.units.find((u) => u.id === e.id)!.hp).toBe(3);
  });

  it('Assault allows a second attack', () => {
    const s = setup(['assault']);
    const r = unit(s, 0, 'runner');
    const e = unit(s, 1, 'guard');
    place(s, [[r, at(5, 5)], [e, at(6, 5)]]);
    s.turn.seenAtStart = [r.id];
    let t = ok(s, 0, { type: 'attack', unit: r.id, target: e.id });
    expect(err(t, 0, { type: 'attack', unit: r.id, target: e.id })).toBe('already_acted');
    t = ok(t, 0, { type: 'playCard', card: 'assault', unit: r.id });
    t = ok(t, 0, { type: 'attack', unit: r.id, target: e.id });
    expect(t.units.find((u) => u.id === e.id)!.hp).toBe(3);
  });

  it('Shield absorbs the first damage', () => {
    const s = setup(['shield']);
    const g = unit(s, 0, 'guard');
    const e = unit(s, 1, 'runner');
    place(s, [[g, at(5, 5)], [e, at(6, 5)]]);
    let t = ok(s, 0, { type: 'playCard', card: 'shield', unit: g.id });
    t = ok(t, 0, { type: 'endTurn' });
    t = ok(t, 1, { type: 'attack', unit: e.id, target: g.id });
    expect(t.units.find((u) => u.id === g.id)!.hp).toBe(5);
    expect(t.units.find((u) => u.id === g.id)!.shieldUntil).toBeNull();
  });

  it('Medkit heals 2 and tells the opponent only the card when the target is unseen', () => {
    const s = setup(['medkit']);
    const g = unit(s, 0, 'guard');
    place(s, [[g, at(3, 8)]]);
    g.hp = 2;
    const t = ok(s, 0, { type: 'playCard', card: 'medkit', unit: g.id });
    expect(t.units.find((u) => u.id === g.id)!.hp).toBe(4);
    const theirs = view(t, 1).events.filter((e) => e.type === 'cardPlayed').at(-1);
    expect(theirs).toEqual({ type: 'cardPlayed', side: 0, card: 'medkit' });
  });

  it('rejects a card not in hand', () => {
    const s = setup([]);
    const g = unit(s, 0, 'guard');
    expect(err(s, 0, { type: 'playCard', card: 'medkit', unit: g.id })).toBe('card_not_in_hand');
  });
});
