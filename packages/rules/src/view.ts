import { key } from './board.ts';
import { canLeap, moveLeft } from './engine.ts';
import { CLASSES } from './ruleset.ts';
import { seenTiles, visibleDecoys, visibleEnemies } from './sight.ts';
import type { Board, CardId, ClassId, GameEvent, MatchState, Modifier, Pos, Result, Side, Variant } from './types.ts';
import { other } from './types.ts';

export interface OwnUnitView {
  readonly id: string;
  readonly cls: ClassId;
  readonly hp: number;
  readonly pos: Pos | null;
  readonly returnsAt: number | null;
  readonly carrying: boolean;
  readonly shielded: boolean;
  readonly silent: boolean;
  /** Night: the enemy sees this unit until its next turn, because it attacked. */
  readonly exposed: boolean;
  /** Half-steps this unit may still move now: 0 outside the side's own turn. */
  readonly moveLeft: number;
  /** It stands on high ground and may leap now instead of moving. */
  readonly canLeap: boolean;
}

/** An enemy entity as the side sees it. A decoy is indistinguishable from a unit. */
export interface EnemyView {
  readonly id: string;
  readonly cls: ClassId;
  readonly hp: number;
  readonly pos: Pos;
  readonly carrying: boolean;
  /** Night: seen because it attacked, wherever it is. */
  readonly exposed: boolean;
}

export type CoreView =
  | { readonly at: 'pedestal'; readonly pos: Pos }
  | { readonly at: 'ground'; readonly pos: Pos }
  | { readonly at: 'unit'; readonly unit: string }
  | { readonly at: 'carried' };

export interface MatchView {
  readonly side: Side;
  readonly first: Side;
  readonly board: Board;
  readonly variant: Variant;
  readonly modifier: Modifier;
  readonly turn: {
    readonly side: Side;
    readonly number: readonly [number, number];
    /** Present only on the side's own turn. */
    readonly own?: {
      readonly activated: readonly string[];
      readonly active: string | null;
      readonly spent: number;
      readonly acted: boolean;
      readonly attacksLeft: number;
      readonly cardPlayed: boolean;
      readonly mustDiscard: number;
      /**
       * Own units whose attacks this turn are surprise attacks (+1): the enemy did not see them at
       * the start of the turn, or they leapt from high ground. Shown so the attack preview is exact.
       */
      readonly surprise: readonly string[];
      /** Own units with Aim on their next attack. */
      readonly aimed: readonly string[];
      /** Enemies a Scout marked this turn: every attack on them is a surprise. */
      readonly marked: readonly string[];
    };
  };
  readonly units: readonly OwnUnitView[];
  readonly enemies: readonly EnemyView[];
  readonly lastKnown: Readonly<Record<string, Pos>>;
  readonly seen: readonly Pos[];
  readonly hand: readonly CardId[];
  readonly deckSize: number;
  readonly opponent: { readonly handSize: number; readonly deckSize: number };
  readonly cores: readonly [CoreView, CoreView];
  readonly smoke: readonly Pos[];
  readonly barricades: readonly Pos[];
  readonly decoys: readonly { readonly id: string; readonly cls: ClassId; readonly pos: Pos }[];
  /** The side's own mines; the enemy's are never shown. */
  readonly mines: readonly Pos[];
  readonly events: readonly GameEvent[];
  readonly result: Result | null;
}

/** Everything a side may know about the match, and nothing more. */
export function view(state: MatchState, side: Side): MatchView {
  const seen = seenTiles(state, side);
  const enemyUnits = visibleEnemies(state, side, seen);
  const enemyDecoys = visibleDecoys(state, side, seen);
  const enemies: EnemyView[] = [
    ...enemyUnits.map((u) => ({ id: u.id, cls: u.cls, hp: u.hp, pos: u.pos as Pos, carrying: u.carrying, exposed: u.exposedUntil !== null })),
    ...enemyDecoys.map((d) => ({ id: d.id, cls: d.cls, hp: CLASSES[d.cls].hp, pos: d.pos, carrying: false, exposed: false })),
  ].sort((a, b) => (a.id < b.id ? -1 : 1));
  const shownIds = new Set(enemies.map((e) => e.id));
  const lastKnown: Record<string, Pos> = {};
  for (const [id, p] of Object.entries(state.lastKnown[side])) if (!shownIds.has(id)) lastKnown[id] = p;
  const core = (owner: Side): CoreView => {
    const c = state.cores[owner];
    if (c.at === 'pedestal') return { at: 'pedestal', pos: state.board.pedestals[owner] };
    if (c.at === 'ground') return { at: 'ground', pos: c.pos };
    const carrier = state.units.find((u) => u.id === c.unit);
    return carrier && (carrier.side === side || shownIds.has(carrier.id)) ? { at: 'unit', unit: c.unit } : { at: 'carried' };
  };
  const t = state.turn;
  const isOwnTurn = t.side === side;
  const ownTurn = {
    activated: [...t.activated], active: t.active, spent: t.spent, acted: t.acted,
    attacksLeft: t.attacksLeft, cardPlayed: t.cardPlayed, mustDiscard: t.mustDiscard,
    surprise: state.units.filter((u) => u.side === side && (!t.seenAtStart.includes(u.id) || t.leapt.includes(u.id))).map((u) => u.id),
    aimed: [...t.aim], marked: [...t.marked],
  };
  return {
    side,
    first: state.first,
    board: state.board,
    variant: state.variant,
    modifier: state.modifier,
    turn: isOwnTurn ? { side: t.side, number: [...state.turnNumber], own: ownTurn } : { side: t.side, number: [...state.turnNumber] },
    units: state.units
      .filter((u) => u.side === side)
      .map((u) => ({
        id: u.id, cls: u.cls, hp: u.hp, pos: u.pos, returnsAt: u.returnsAt, carrying: u.carrying,
        shielded: u.shieldUntil !== null, silent: u.silentUntil !== null,
        exposed: u.exposedUntil !== null,
        moveLeft: isOwnTurn ? moveLeft(state, u) : 0,
        canLeap: isOwnTurn && canLeap(state, u),
      })),
    enemies,
    lastKnown,
    seen: [...seen].sort((a, b) => a - b).map((k) => ({ x: k % 1000, y: Math.floor(k / 1000) })),
    hand: [...state.hands[side]],
    deckSize: state.decks[side].length,
    opponent: { handSize: state.hands[other(side)].length, deckSize: state.decks[other(side)].length },
    cores: [core(0), core(1)],
    smoke: state.smoke.flatMap((e) => e.tiles),
    barricades: state.barricades.flatMap((e) => (e.side === side ? e.tiles : e.tiles.filter((p) => seen.has(key(p))))),
    decoys: state.decoys.filter((d) => d.side === side).map((d) => ({ id: d.id, cls: d.cls, pos: d.pos })),
    mines: state.mines.filter((m) => m.side === side).map((m) => m.pos),
    events: state.events.filter((e) => e.to === 'both' || e.to === side).map((e) => e.event),
    result: state.result,
  };
}
