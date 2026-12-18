import { apply, createMatch } from '../src/index.ts';
import type { CardId, ClassId, Intent, MatchConfig, MatchState, Pos, Side, Unit } from '../src/index.ts';

/** An open 17 × 11 test map: bases at columns 1 and 15, pedestals at columns 6 and 10 on row 5. */
export const OPEN: readonly string[] = [
  '.................',
  '.................',
  '.................',
  '.................',
  '.A.............B.',
  '.A....a...b....B.',
  '.A.............B.',
  '.................',
  '.................',
  '.................',
  '.................',
];

export const DECK: CardId[] = ['sprint', 'shield', 'medkit', 'aim', 'scan', 'smoke', 'barricade', 'decoy'];

export function match(over: Partial<MatchConfig> = {}): MatchState {
  return createMatch({
    seed: 1,
    map: OPEN,
    squads: [['runner', 'scout', 'guard'], ['runner', 'scout', 'guard']],
    decks: [DECK, DECK],
    ...over,
  });
}

/** Units of a side, by class, in squad order. */
export function units(state: MatchState, side: Side, cls?: ClassId): Unit[] {
  return state.units.filter((u) => u.side === side && (!cls || u.cls === cls));
}

export function unit(state: MatchState, side: Side, cls: ClassId): Unit {
  const u = units(state, side, cls)[0];
  if (!u) throw new Error(`no ${cls} on side ${side}`);
  return u;
}

/** Puts units where a test needs them, parks the rest out of everyone's sight. */
export function place(state: MatchState, spots: [Unit, Pos][]): void {
  const parked: Pos[] = [{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 16, y: 0 }, { x: 16, y: 10 }, { x: 8, y: 0 }, { x: 8, y: 10 }];
  const moved = new Set(spots.map(([u]) => u.id));
  let i = 0;
  for (const u of state.units) if (!moved.has(u.id)) u.pos = parked[i++] ?? null;
  for (const [u, p] of spots) u.pos = p;
}

/** Makes `side` the side in turn, on a fresh turn, with the given turn number. */
export function turnOf(state: MatchState, side: Side, number = 3): void {
  state.turn = {
    side, activated: [], active: null, spent: 0, acted: false, attacksLeft: 0, cardPlayed: false,
    mustDiscard: 0, seenAtStart: [], sprint: [], aim: [], assault: [], scan: [], leapt: [], marked: [], markers: [],
  };
  state.turnNumber[side] = number;
  state.first = side === 0 ? 1 : 0;
}

export function ok(state: MatchState, side: Side, intent: Intent): MatchState {
  const r = apply(state, side, intent);
  if (!r.ok) throw new Error(`rejected: ${r.error} for ${JSON.stringify(intent)}`);
  return r.state;
}

export function err(state: MatchState, side: Side, intent: Intent): string {
  const r = apply(state, side, intent);
  if (r.ok) throw new Error(`accepted: ${JSON.stringify(intent)}`);
  return r.error;
}

export const at = (x: number, y: number): Pos => ({ x, y });
