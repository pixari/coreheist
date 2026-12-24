import { createMatch, moveOptions, view } from '@coreheist/rules';
import type { MatchState, MatchView } from '@coreheist/rules';
import { describe, expect, it } from 'vitest';
import { canAct, cardTargets, clickCard, clickSquad, clickTile, highlights, IDLE, previewAt, returnRule, specialTargets } from '../src/match/input.ts';
import { coach } from '../src/match/coach.ts';

const OPEN = [
  '.................', '.................', '.................', '.................',
  '.A.............B.', '.A....a...b....B.', '.A.............B.',
  '.................', '.................', '.................', '.................',
];

function setup(): { s: MatchState; v: () => MatchView } {
  const s = createMatch({
    seed: 1, map: OPEN,
    squads: [['runner', 'scout', 'guard'], ['runner', 'scout', 'guard']],
    decks: [['sprint', 'shield', 'medkit', 'aim', 'scan', 'smoke', 'barricade', 'decoy'], ['sprint', 'shield', 'medkit', 'aim', 'scan', 'smoke', 'barricade', 'decoy']],
  });
  s.first = 1;
  s.turn = { side: 0, activated: [], active: null, spent: 0, acted: false, attacksLeft: 0, cardPlayed: false, mustDiscard: 0, seenAtStart: [], sprint: [], aim: [], assault: [], scan: [], leapt: [], marked: [], markers: [] };
  s.turnNumber = [3, 3];
  s.hands[0] = ['sprint', 'scan', 'decoy', 'quickReturn'];
  const [r, sc, g, er, es, eg] = s.units;
  r!.pos = { x: 4, y: 5 }; sc!.pos = { x: 3, y: 2 }; g!.pos = { x: 1, y: 5 };
  er!.pos = { x: 5, y: 5 }; es!.pos = { x: 15, y: 0 }; eg!.pos = { x: 15, y: 10 };
  return { s, v: () => view(s, 0) };
}

describe('input', () => {
  it('selects, highlights moves and attacks, then moves', () => {
    const { s, v } = setup();
    const r = s.units[0]!;
    const sel = clickTile(v(), IDLE, r.pos!);
    expect(sel.state.selected).toBe(r.id);
    const h = highlights(v(), sel.state);
    expect(h.moves).toEqual(moveOptions(v(), r.id));
    expect(h.attacks).toEqual([{ x: 5, y: 5 }]);
    expect(clickTile(v(), sel.state, { x: 5, y: 5 }).intent).toEqual({ type: 'attack', unit: r.id, target: s.units[3]!.id });
    expect(clickTile(v(), sel.state, { x: 4, y: 7 }).intent).toEqual({ type: 'move', unit: r.id, to: { x: 4, y: 7 } });
  });

  it('moves next to a reachable enemy and attacks it, never diagonally', () => {
    const { s, v } = setup();
    const r = s.units[0]!;
    const enemy = s.units[3]!;
    enemy.pos = { x: 6, y: 6 };
    const sel = clickTile(v(), IDLE, r.pos!);
    const h = highlights(v(), sel.state);
    expect(h.attacks).toEqual([]);
    expect(h.reach).toEqual([{ x: 6, y: 6 }]);
    const o = clickTile(v(), sel.state, { x: 6, y: 6 });
    expect(o.intent?.type).toBe('move');
    const to = (o.intent as { to: { x: number; y: number } }).to;
    expect(Math.abs(to.x - 6) + Math.abs(to.y - 6)).toBe(1);
    expect(o.then).toEqual({ type: 'attack', unit: r.id, target: enemy.id });
  });

  it('a unit out of moves with nobody next to it is done', () => {
    const { s, v } = setup();
    const r = s.units[0]!;
    s.units[3]!.pos = { x: 12, y: 5 };
    s.turn.activated = [r.id]; s.turn.active = r.id; s.turn.spent = 8; s.turn.attacksLeft = 1;
    expect(canAct(v(), v().units[0]!)).toBe(false);
    s.units[3]!.pos = { x: 4, y: 4 };
    expect(canAct(v(), v().units[0]!)).toBe(true);
  });

  it('clicking empty unreachable ground clears the selection', () => {
    const { s, v } = setup();
    const sel = clickTile(v(), IDLE, s.units[0]!.pos!);
    const o = clickTile(v(), sel.state, { x: 14, y: 9 });
    expect(o.intent).toBeUndefined();
    expect(o.state.selected).toBeNull();
  });

  it('plays a unit card straight on the selected unit', () => {
    const { s, v } = setup();
    const sel = clickTile(v(), IDLE, s.units[1]!.pos!);
    expect(clickCard(v(), sel.state, 'sprint').intent).toEqual({ type: 'playCard', card: 'sprint', unit: s.units[1]!.id });
  });

  it('targets tile cards, and a decoy takes the chosen look', () => {
    const { v } = setup();
    const pending = clickCard(v(), IDLE, 'decoy');
    expect(pending.state.card).toBe('decoy');
    expect(cardTargets(v(), 'decoy').length).toBeGreaterThan(0);
    const o = clickTile(v(), { ...pending.state, decoyLook: 'guard' }, { x: 4, y: 3 });
    expect(o.intent).toEqual({ type: 'playCard', card: 'decoy', at: { x: 4, y: 3 }, looksLike: 'guard' });
    const scan = clickTile(v(), clickCard(v(), IDLE, 'scan').state, { x: 12, y: 8 });
    expect(scan.intent).toEqual({ type: 'playCard', card: 'scan', at: { x: 12, y: 8 } });
  });

  it('brings back a downed unit from the squad panel', () => {
    const { s, v } = setup();
    const g = s.units[2]!;
    const sc = s.units[1]!;
    g.pos = null; g.returnsAt = 5;
    sc.pos = null; sc.returnsAt = 5;
    const pending = clickCard(v(), IDLE, 'quickReturn');
    expect(pending.state.card).toBe('quickReturn');
    expect(clickSquad(v(), pending.state, g.id).intent).toEqual({ type: 'playCard', card: 'quickReturn', unit: g.id });
  });

  it('turns a card click into a discard when the hand is too big', () => {
    const { s, v } = setup();
    s.turn.mustDiscard = 1;
    expect(clickCard(v(), IDLE, 'scan').intent).toEqual({ type: 'discard', card: 'scan' });
    expect(clickTile(v(), IDLE, s.units[0]!.pos!).hint).toMatch(/Discard/);
  });

  it('does nothing outside the own turn', () => {
    const { s, v } = setup();
    s.turn.side = 1;
    expect(highlights(v(), { ...IDLE, selected: s.units[0]!.id }).moves).toEqual([]);
    expect(clickTile(v(), IDLE, s.units[0]!.pos!).intent).toBeUndefined();
  });

  it('passes the core to an adjacent ally', () => {
    const { s, v } = setup();
    const r = s.units[0]!;
    const g = s.units[2]!;
    g.pos = { x: 4, y: 6 };
    r.carrying = true;
    s.cores[1] = { at: 'unit', unit: r.id };
    const passing = { ...IDLE, selected: r.id, passing: true };
    expect(highlights(v(), passing).passes).toEqual([{ x: 4, y: 6 }]);
    expect(clickTile(v(), passing, { x: 4, y: 6 }).intent).toEqual({ type: 'passCore', unit: r.id, to: g.id });
  });

  it('does not waste Aim on a unit that has already attacked, and says why an attack is refused', () => {
    const { s, v } = setup();
    const r = s.units[0]!;
    s.hands[0] = ['aim', 'scan'];
    s.turn.active = r.id; s.turn.activated = [r.id]; s.turn.acted = true; s.turn.attacksLeft = 0;
    const sel = { ...IDLE, selected: r.id };
    const aim = clickCard(v(), sel, 'aim');
    expect(aim.intent).toBeUndefined();
    expect(aim.hint).toMatch(/before attacking/);
    expect(clickTile(v(), sel, { x: 5, y: 5 }).hint).toBe('This unit has already attacked this turn.');
    s.turn.attacksLeft = 1;
    expect(clickCard(v(), sel, 'aim').intent).toEqual({ type: 'playCard', card: 'aim', unit: r.id });
  });

  it('tells how returns work before and after the point of no return', () => {
    const { s, v } = setup();
    expect(returnRule(v())).toMatch(/unlimited until turn 10/);
    s.turnNumber = [10, 10];
    expect(returnRule(v())).toMatch(/out for good/);
  });

  it('leaps down from high ground onto an enemy in reach', () => {
    const rows = OPEN.map((r) => [...r]);
    (rows[2] as string[])[4] = '^';
    (rows[8] as string[])[12] = '^';
    const s = createMatch({
      seed: 1, map: rows.map((r) => r.join('')),
      squads: [['runner', 'scout', 'guard'], ['runner', 'scout', 'guard']],
      decks: [['sprint', 'shield', 'medkit', 'aim', 'scan', 'smoke', 'barricade', 'decoy'], ['sprint', 'shield', 'medkit', 'aim', 'scan', 'smoke', 'barricade', 'decoy']],
    });
    s.first = 1;
    s.turn = { side: 0, activated: [], active: null, spent: 0, acted: false, attacksLeft: 0, cardPlayed: false, mustDiscard: 0, seenAtStart: [], sprint: [], aim: [], assault: [], scan: [], leapt: [], marked: [], markers: [] };
    s.turnNumber = [3, 3];
    const [r, sc, g, er, es, eg] = s.units;
    g!.pos = { x: 4, y: 2 }; r!.pos = { x: 1, y: 4 }; sc!.pos = { x: 1, y: 6 };
    er!.pos = { x: 5, y: 4 }; es!.pos = { x: 15, y: 0 }; eg!.pos = { x: 15, y: 10 };
    const v = view(s, 0);
    const sel = clickTile(v, IDLE, g!.pos!);
    const h = highlights(v, sel.state);
    expect(h.leaps).toContainEqual({ x: 4, y: 4 });
    const o = clickTile(v, sel.state, { x: 5, y: 4 });
    expect(o.intent?.type).toBe('leap');
    expect(o.then).toEqual({ type: 'attack', unit: g!.id, target: er!.id });
  });

  it('offers a shove to a Guardian next to an enemy, and turns the click into the intent', () => {
    const { s, v } = setup();
    const g = s.units[2]!;
    const enemy = s.units[3]!;
    g.pos = { x: 4, y: 4 };
    enemy.pos = { x: 5, y: 4 };
    const u = v().units.find((x) => x.id === g.id)!;
    expect(specialTargets(v(), u, 'shove')).toEqual([{ x: 5, y: 4 }]);
    expect(specialTargets(v(), u, 'mark')).toEqual([]);
    const o = clickTile(v(), { ...IDLE, selected: g.id, special: 'shove' }, { x: 5, y: 4 });
    expect(o.intent).toEqual({ type: 'shove', unit: g.id, target: enemy.id });
  });

  it('on touch, the first tap on a destination shows the path and the second one moves', () => {
    const { s, v } = setup();
    const r = s.units[0]!;
    const touch = { confirm: true };
    const sel = clickTile(v(), IDLE, r.pos!, touch).state;
    const first = clickTile(v(), sel, { x: 4, y: 7 }, touch);
    expect(first.intent).toBeUndefined();
    expect(first.state.preview).toMatchObject({ kind: 'move', at: { x: 4, y: 7 } });
    const h = highlights(v(), first.state);
    expect(h.path.at(-1)).toEqual({ x: 4, y: 7 });
    expect(h.threat.length).toBeGreaterThan(0);
    expect(coach(v(), first.state, true, false).text).toMatch(/^Tap again to move here \(2 steps\)/);
    // Another tile moves the preview there instead of acting.
    const other = clickTile(v(), first.state, { x: 4, y: 3 }, touch);
    expect(other.intent).toBeUndefined();
    expect(other.state.preview?.at).toEqual({ x: 4, y: 3 });
    const second = clickTile(v(), first.state, { x: 4, y: 7 }, touch);
    expect(second.intent).toEqual({ type: 'move', unit: r.id, to: { x: 4, y: 7 } });
    expect(second.state.preview).toBeNull();
  });

  it('previews an attack with its damage and what is left, then strikes on the second tap', () => {
    const { s, v } = setup();
    const r = s.units[0]!;
    const enemy = s.units[3]!;
    const sel = clickTile(v(), IDLE, r.pos!).state;
    const p = previewAt(v(), sel, enemy.pos!);
    expect(p).toMatchObject({ kind: 'attack', target: enemy.id, via: null });
    if (p?.kind !== 'attack') throw new Error('no attack preview');
    expect(p.forecast.hpLeft).toBe(Math.max(0, enemy.hp - p.forecast.damage));
    const first = clickTile(v(), sel, enemy.pos!, { confirm: true });
    expect(first.intent).toBeUndefined();
    expect(highlights(v(), first.state).aim).toEqual(enemy.pos);
    expect(coach(v(), first.state, true, false).text).toContain(`attack the enemy Runner: −${p.forecast.damage}`);
    expect(clickTile(v(), first.state, enemy.pos!, { confirm: true }).intent).toEqual({ type: 'attack', unit: r.id, target: enemy.id });
  });

  it('a mouse click acts at once, and no preview is offered for a unit that cannot act', () => {
    const { s, v } = setup();
    const r = s.units[0]!;
    const sel = clickTile(v(), IDLE, r.pos!).state;
    expect(clickTile(v(), sel, { x: 4, y: 7 }).intent?.type).toBe('move');
    expect(previewAt(v(), { ...sel, card: 'scan' }, { x: 4, y: 7 })).toBeNull();
    s.turn = { ...s.turn, side: 1 };
    expect(previewAt(v(), sel, { x: 4, y: 7 })).toBeNull();
  });

  it('coaches what matters most: the stolen core, then an ended turn', () => {
    const { s, v } = setup();
    expect(coach(v(), IDLE, true, true).text).toBe('Every unit has acted. Tap End turn.');
    s.units[3]!.carrying = true;
    s.cores[0] = { at: 'unit', unit: s.units[3]!.id };
    expect(coach(v(), IDLE, true, true)).toMatchObject({ tone: 'danger' });
  });

  it('words the coach line for a mouse: click, and keys', () => {
    const { s, v } = setup();
    const r = s.units[0]!;
    expect(coach(v(), IDLE, false, false).text).toContain('Select a unit (1 2 3)');
    const sel = clickTile(v(), IDLE, r.pos!).state;
    const hover = { ...sel, preview: previewAt(v(), sel, { x: 4, y: 7 }) };
    expect(coach(v(), hover, false, false).text).toMatch(/^Click to move here/);
    expect(coach(v(), IDLE, false, true).text).toBe('Every unit has acted. End the turn (E).');
  });
});
