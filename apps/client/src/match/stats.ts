/**
 * The numbers of a finished match for the result screen, from the person's view only: what they did,
 * and what they saw happen to them. Nothing hidden from the side is counted.
 */
import type { MatchView } from '@coreheist/rules';

export interface MatchStats {
  /** Damage the person's units dealt, and took. */
  readonly dealt: number;
  readonly taken: number;
  /** Enemy units the person downed, and own units downed. */
  readonly downs: number;
  readonly lost: number;
  readonly cards: number;
  /** Tiles the person's units walked. */
  readonly tiles: number;
}

export function matchStats(v: MatchView): MatchStats {
  const own = new Set(v.units.map((u) => u.id));
  let dealt = 0, taken = 0, downs = 0, lost = 0, cards = 0, tiles = 0;
  for (const e of v.events) {
    switch (e.type) {
      case 'attacked':
        if (own.has(e.unit)) dealt += e.damage;
        else if (own.has(e.target)) taken += e.damage;
        break;
      case 'mineTriggered':
        if (own.has(e.unit)) taken += e.damage;
        break;
      case 'downed':
        if (own.has(e.unit)) lost += 1;
        else downs += 1;
        break;
      case 'cardPlayed':
        if (e.side === v.side) cards += 1;
        break;
      case 'moved':
        if (own.has(e.unit)) tiles += e.path.length;
        break;
      default:
        break;
    }
  }
  return { dealt, taken, downs, lost, cards, tiles };
}
