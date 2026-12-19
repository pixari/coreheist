import type { CardId, ClassId } from './types.ts';

export interface ClassStats {
  readonly hp: number;
  readonly move: number;
  readonly sight: number;
  readonly damage: number;
}

/** Rules v0.1 (Phase 0 simulation, 2026-12-18). */
export const CLASSES: Readonly<Record<ClassId, ClassStats>> = {
  runner: { hp: 3, move: 4, sight: 3, damage: 1 },
  scout: { hp: 3, move: 3, sight: 5, damage: 1 },
  guard: { hp: 5, move: 3, sight: 3, damage: 1 },
};

export const CLASS_IDS: readonly ClassId[] = ['runner', 'scout', 'guard'];

export const CARD_IDS: readonly CardId[] = [
  'sprint', 'throw', 'quickReturn', 'scan', 'decoy', 'silence',
  'smoke', 'barricade', 'aim', 'assault', 'shield', 'medkit',
  'mine', 'hook', 'swap',
];

export const RULES = {
  squadSize: 3,
  maxSameClass: 2,
  deckSize: 8,
  maxCopies: 2,
  startHand: 3,
  handLimit: 5,
  turnLimit: 16,
  /** Units the starting side may activate on its very first turn. */
  firstTurnUnits: 2,
  pedestalFromEdge: 6,
  surpriseBonus: 1,
  carrierSlowdown: 1,
  /** Own turns skipped by a downed unit before it returns. */
  downTurns: 1,
  alarmRevealTurn: 9,
  alarmNoReturnTurn: 10,
  sprintBonus: 2,
  throwRange: 3,
  scanRadius: 2,
  decoyRange: 3,
  decoyTurns: 2,
  smokeRange: 4,
  aimBonus: 1,
  medkitHeal: 2,
  /** Mine: placed within this many tiles of a unit, lasts this many own turns, deals this damage. */
  mineRange: 2,
  mineTurns: 3,
  mineDamage: 1,
  /** Hook: pulls an enemy in a straight line from this far (2 or more) to the tile next to the unit. */
  hookRange: 3,
  /** Swap: two own units this close trade places. */
  swapRange: 5,
  /** Extra sight on high ground. */
  highSightBonus: 2,
  /** Farthest a leap from high ground lands, in steps. */
  leapRange: 2,
  /** Extra half-steps a Runner pays to slip through a tile held by an enemy. */
  slipCost: 2,
} as const;
