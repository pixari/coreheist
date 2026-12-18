import { describe, expect, it } from 'vitest';
import { apply, createMatch, view } from '../src/index.ts';
import { DECK, OPEN, at, err, match, ok, place, turnOf, unit } from './helpers.ts';

describe('match-setup', () => {
  it('rejects three of a kind and accepts two', () => {
    expect(() => match({ squads: [['guard', 'guard', 'guard'], ['runner', 'scout', 'guard']] })).toThrow(/at most 2/);
    expect(() => match({ squads: [['runner', 'runner', 'scout'], ['runner', 'scout', 'guard']] })).not.toThrow();
  });

  it('rejects a deck with three copies', () => {
    const bad = ['sprint', 'sprint', 'sprint', 'aim', 'scan', 'smoke', 'barricade', 'decoy'] as const;
    expect(() => match({ decks: [[...bad], DECK] })).toThrow(/copies/);
  });

  it('starts every unit on its base', () => {
    const s = match();
    for (const u of s.units) expect(s.board.bases[u.side].some((b) => b.x === u.pos?.x && b.y === u.pos.y)).toBe(true);
  });

  it('gives the same opening for the same seed', () => {
    const a = match({ seed: 42 });
    const b = match({ seed: 42 });
    expect(a.first).toBe(b.first);
    expect(a.hands).toEqual(b.hands);
  });

  it('gives the second player four cards and the first three, plus the first draw', () => {
    const s = match();
    const second = s.first === 0 ? 1 : 0;
    expect(s.hands[second]).toHaveLength(4);
    expect(s.hands[s.first]).toHaveLength(4); // three, plus the draw of its first turn
  });

  it('lets the first player activate only two units in its first turn', () => {
    let s = match();
    const side = s.first;
    const [a, b, c] = s.units.filter((u) => u.side === side);
    const dx = side === 0 ? 1 : -1;
    s = ok(s, side, { type: 'move', unit: a!.id, to: at(a!.pos!.x + dx, a!.pos!.y) });
    s = ok(s, side, { type: 'move', unit: b!.id, to: at(b!.pos!.x + dx, b!.pos!.y) });
    expect(err(s, side, { type: 'move', unit: c!.id, to: at(c!.pos!.x + dx, c!.pos!.y) })).toBe('first_turn_limit');
  });
});

describe('turn', () => {
  it('rejects intents out of turn', () => {
    const s = match();
    expect(err(s, s.first === 0 ? 1 : 0, { type: 'endTurn' })).toBe('not_your_turn');
  });

  it('hands over when a side ends early', () => {
    const s = match();
    const t = ok(s, s.first, { type: 'endTurn' });
    expect(t.turn.side).not.toBe(s.first);
  });

  it('rejects a unit acting twice and a move after an attack', () => {
    const s = match();
    turnOf(s, 0);
    const r = unit(s, 0, 'runner');
    const g = unit(s, 0, 'guard');
    const e = unit(s, 1, 'scout');
    place(s, [[r, at(5, 5)], [g, at(5, 2)], [e, at(6, 5)]]);
    let t = ok(s, 0, { type: 'attack', unit: r.id, target: e.id });
    expect(err(t, 0, { type: 'move', unit: r.id, to: at(4, 5) })).toBe('already_acted');
    t = ok(t, 0, { type: 'move', unit: g.id, to: at(5, 3) });
    expect(err(t, 0, { type: 'move', unit: r.id, to: at(4, 5) })).toBe('already_activated');
  });

  it('allows a move split within the budget', () => {
    let s = match();
    turnOf(s, 0);
    const r = unit(s, 0, 'runner');
    place(s, [[r, at(3, 2)]]);
    s = ok(s, 0, { type: 'move', unit: r.id, to: at(5, 2) });
    s = ok(s, 0, { type: 'move', unit: r.id, to: at(7, 2) });
    expect(err(s, 0, { type: 'move', unit: r.id, to: at(8, 2) })).toBe('out_of_range');
  });

  it('draws at the start of a turn and asks for a discard over five cards', () => {
    let s = match();
    const next = s.first === 0 ? 1 : 0;
    s.hands[next] = ['sprint', 'shield', 'medkit', 'aim', 'scan'];
    s = ok(s, s.first, { type: 'endTurn' });
    expect(s.hands[next]).toHaveLength(6);
    expect(err(s, next, { type: 'endTurn' })).toBe('must_discard');
    s = ok(s, next, { type: 'discard', card: 'scan' });
    expect(s.hands[next]).toHaveLength(5);
  });

  it('draws nothing from an empty deck', () => {
    let s = match();
    const next = s.first === 0 ? 1 : 0;
    s.decks[next] = [];
    const before = s.hands[next].length;
    s = ok(s, s.first, { type: 'endTurn' });
    expect(s.hands[next]).toHaveLength(before);
  });

  it('allows one card per turn', () => {
    let s = match();
    turnOf(s, 0);
    s.hands[0] = ['medkit', 'shield'];
    const g = unit(s, 0, 'guard');
    s = ok(s, 0, { type: 'playCard', card: 'shield', unit: g.id });
    expect(err(s, 0, { type: 'playCard', card: 'medkit', unit: g.id })).toBe('card_already_played');
  });

  it('rejects an attack on an unseen enemy like an attack on nothing', () => {
    const s = match();
    turnOf(s, 0);
    const r = unit(s, 0, 'runner');
    const e = unit(s, 1, 'scout');
    place(s, [[r, at(5, 5)], [e, at(6, 5)]]);
    e.silentUntil = 99;
    // Silenced but adjacent: visible. Move it out of adjacency and silence hides it.
    e.pos = at(7, 5);
    expect(err(s, 0, { type: 'attack', unit: r.id, target: e.id })).toBe('invalid_target');
    expect(err(s, 0, { type: 'attack', unit: r.id, target: 'nobody' })).toBe('invalid_target');
  });
});

describe('engine', () => {
  it('never mutates its input', () => {
    const s = match();
    const copy = JSON.stringify(s);
    apply(s, s.first, { type: 'endTurn' });
    expect(JSON.stringify(s)).toBe(copy);
  });

  it('replays to the same state from the same intents', () => {
    const run = () => {
      let s = createMatch({ seed: 7, map: 'alpha', squads: [['runner', 'scout', 'guard'], ['scout', 'scout', 'guard']], decks: [DECK, DECK] });
      for (let i = 0; i < 6; i++) {
        const side = s.turn.side;
        while (s.turn.mustDiscard > 0) s = ok(s, side, { type: 'discard', card: s.hands[side][0]! });
        s = ok(s, side, { type: 'endTurn' });
      }
      return s;
    };
    expect(run()).toEqual(run());
  });

  it('survives a JSON round trip', () => {
    const s = match();
    const back = JSON.parse(JSON.stringify(s)) as typeof s;
    expect(apply(back, back.first, { type: 'endTurn' })).toEqual(apply(s, s.first, { type: 'endTurn' }));
  });

  it('loads every catalog map', () => {
    for (const map of ['alpha', 'bravo']) {
      const s = createMatch({ seed: 1, map, squads: [['runner', 'scout', 'guard'], ['runner', 'scout', 'guard']], decks: [DECK, DECK] });
      expect(view(s, 0).board.width).toBe(17);
    }
  });

  it('keeps the open test map valid', () => {
    expect(() => match({ map: OPEN })).not.toThrow();
  });
});
