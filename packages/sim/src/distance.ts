import { key, neighbours, stepCost, tileAt } from '@coreheist/rules';
import type { Board, Pos } from '@coreheist/rules';

export const FAR = 1e6;

/**
 * Half-steps from every tile to `target`, ignoring units: the cost of the cheapest walk that ends on
 * `target`. Tiles in `avoid` are never crossed (but `target` itself may be in it).
 */
export function distanceTo(board: Board, target: Pos, avoid?: ReadonlySet<number>): Map<number, number> {
  const dist = new Map<number, number>([[key(target), 0]]);
  // Bucket queue: costs are small integers.
  const buckets: Pos[][] = [[target]];
  for (let d = 0; d < buckets.length; d++) {
    for (const p of buckets[d] ?? []) {
      if (dist.get(key(p)) !== d) continue;
      const enter = stepCost(board, p);
      for (const q of neighbours(board, p)) {
        if (tileAt(board, q) === 'wall' || avoid?.has(key(q))) continue;
        const nd = d + enter;
        if (nd < (dist.get(key(q)) ?? FAR)) {
          dist.set(key(q), nd);
          (buckets[nd] ??= []).push(q);
        }
      }
    }
  }
  return dist;
}

/** Static distances, computed once per target for one board. */
export class Distances {
  private readonly cache = new Map<number, Map<number, number>>();

  private readonly board: Board;

  constructor(board: Board) {
    this.board = board;
  }

  to(target: Pos): Map<number, number> {
    let d = this.cache.get(key(target));
    if (!d) {
      d = distanceTo(this.board, target);
      this.cache.set(key(target), d);
    }
    return d;
  }

  between(from: Pos, to: Pos): number {
    return this.to(to).get(key(from)) ?? FAR;
  }
}
