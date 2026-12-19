import { describe, expect, it } from 'vitest';
import { apply, CARD_IDS, CLASS_IDS, createMatch, key, seenTiles, view } from '../src/index.ts';
import type { CardId, ClassId, Intent, MatchState, MatchView, Side } from '../src/index.ts';
import { next, seedRng } from '../src/rng.ts';
import type { RngState } from '../src/rng.ts';

const pick = <T>(r: RngState, xs: readonly T[]): T => xs[Math.floor(next(r) * xs.length)] as T;

/** A player that knows only its view and tries random intents. */
function randomIntent(r: RngState, v: MatchView): Intent {
  const own = v.turn.own;
  if (own && own.mustDiscard > 0) return { type: 'discard', card: pick(r, v.hand) };
  const mine = v.units.filter((u) => u.pos);
  const u = mine.length ? pick(r, mine) : undefined;
  const roll = next(r);
  if (u?.pos && roll < 0.45) {
    return { type: 'move', unit: u.id, to: { x: u.pos.x + Math.floor(next(r) * 9) - 4, y: u.pos.y + Math.floor(next(r) * 9) - 4 } };
  }
  if (u?.pos && roll < 0.6 && v.enemies.length) return { type: 'attack', unit: u.id, target: pick(r, v.enemies).id };
  if (roll < 0.75 && v.hand.length) {
    const card = pick(r, v.hand);
    const unitId = pick(r, v.units).id;
    const spot = { x: Math.floor(next(r) * v.board.width), y: Math.floor(next(r) * v.board.height) };
    if (card === 'throw') return { type: 'playCard', card, unit: unitId, to: pick(r, v.units).id };
    if (card === 'scan' || card === 'smoke' || card === 'barricade' || card === 'mine') return { type: 'playCard', card, at: spot };
    if (card === 'hook' && v.enemies.length) return { type: 'playCard', card, unit: unitId, target: pick(r, v.enemies).id };
    if (card === 'hook' || card === 'swap') return { type: 'playCard', card: 'swap', unit: unitId, with: pick(r, v.units).id };
    if (card === 'decoy') return { type: 'playCard', card, at: spot, looksLike: pick(r, CLASS_IDS) };
    return { type: 'playCard', card, unit: unitId };
  }
  if (u?.carrying && roll < 0.8) return { type: 'passCore', unit: u.id, to: pick(r, v.units).id };
  return { type: 'endTurn' };
}

function randomSquad(r: RngState): ClassId[] {
  for (;;) {
    const s = [pick(r, CLASS_IDS), pick(r, CLASS_IDS), pick(r, CLASS_IDS)];
    if (CLASS_IDS.every((c) => s.filter((x) => x === c).length <= 2)) return s;
  }
}

function randomDeck(r: RngState): CardId[] {
  const pool = [...CARD_IDS, ...CARD_IDS];
  const out: CardId[] = [];
  while (out.length < 8) out.push(pool.splice(Math.floor(next(r) * pool.length), 1)[0] as CardId);
  return out;
}

/** Every enemy shown is really there and really visible; nothing else about enemies leaks. */
function checkView(state: MatchState, side: Side, everSeen: Set<string>): void {
  const v = view(state, side);
  const seen = seenTiles(state, side);
  for (const e of v.enemies) {
    const u = state.units.find((x) => x.id === e.id);
    const d = state.decoys.find((x) => x.id === e.id);
    expect(u ?? d, 'enemy entry exists').toBeTruthy();
    expect(u?.side ?? d?.side).not.toBe(side);
    const revealed = u?.carrying && state.variant === 'B' && state.turnNumber[side] >= 9;
    expect(seen.has(key(e.pos)) || revealed, 'enemy shown only where seen').toBe(true);
    expect(e).not.toHaveProperty('returnsAt');
  }
  for (const e of v.enemies) everSeen.add(e.id);
  for (const ev of v.events) {
    for (const k of ['unit', 'target', 'into', 'id'] as const) {
      const val = (ev as Record<string, unknown>)[k];
      if (typeof val === 'string') everSeen.add(val);
    }
  }
  const { events: _events, ...rest } = v;
  const text = JSON.stringify(rest);
  const enemyIds = [
    ...state.units.filter((x) => x.side !== side).map((x) => x.id),
    ...state.decoys.filter((x) => x.side !== side).map((x) => x.id),
  ];
  for (const eid of enemyIds) if (text.includes(eid) && !everSeen.has(eid)) throw new Error(`leaked ${eid}: ${text.slice(Math.max(0, text.indexOf(eid) - 200), text.indexOf(eid) + 60)}`);
}

describe('fog of war', () => {
  it('never leaks an enemy through the view in random matches', () => {
    const r = seedRng(2026);
    let finished = 0;
    for (let m = 0; m < 24; m++) {
      let s = createMatch({
        seed: m, map: m % 2 ? 'alpha' : 'bravo', squads: [randomSquad(r), randomSquad(r)], decks: [randomDeck(r), randomDeck(r)],
        variant: m % 3 ? 'B' : 'A', modifier: m % 4 === 0 ? 'thickFog' : 'none',
      });
      const everSeen: [Set<string>, Set<string>] = [new Set(), new Set()];
      for (let step = 0; step < 1500 && !s.result; step++) {
        const side = s.turn.side;
        const res = apply(s, side, randomIntent(r, view(s, side)));
        if (res.ok) s = res.state;
        else if (step % 40 === 39) {
          const end = apply(s, side, { type: 'endTurn' });
          if (end.ok) s = end.state;
        }
        {
          checkView(s, 0, everSeen[0]);
          checkView(s, 1, everSeen[1]);
        }
      }
      if (s.result) finished++;
    }
    expect(finished).toBeGreaterThan(0);
  });
});
