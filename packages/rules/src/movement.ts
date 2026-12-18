import { inside, key, neighbours, same, tileAt } from './board.ts';
import type { Board, Pos } from './types.ts';

/** Cost of entering a tile, in half-steps: open 2, slow or high ground 4, lane 1. */
export function stepCost(board: Board, p: Pos): number {
  if (board.lane.some((l) => same(l, p))) return 1;
  const t = tileAt(board, p);
  return t === 'slow' || t === 'high' ? 4 : 2;
}

export interface PathNode {
  readonly cost: number;
  readonly prev: Pos | null;
  readonly pos: Pos;
}

/**
 * Cheapest paths in half-steps from `from` within `budget`, never entering walls or tiles for which
 * `blocked` is true. The one path search used by the engine and by every player of the game.
 */
export function searchPaths(
  board: Board, from: Pos, budget: number, blocked: (p: Pos) => boolean, extra: (p: Pos) => number = () => 0,
): Map<number, PathNode> {
  const best = new Map<number, PathNode>([[key(from), { cost: 0, prev: null, pos: from }]]);
  const open: { cost: number; pos: Pos }[] = [{ cost: 0, pos: from }];
  while (open.length) {
    let i = 0;
    for (let j = 1; j < open.length; j++) if ((open[j] as { cost: number }).cost < (open[i] as { cost: number }).cost) i = j;
    const cur = open.splice(i, 1)[0] as { cost: number; pos: Pos };
    if (cur.cost > (best.get(key(cur.pos))?.cost ?? Infinity)) continue;
    for (const q of neighbours(board, cur.pos)) {
      if (!inside(board, q) || tileAt(board, q) === 'wall' || blocked(q)) continue;
      const c = cur.cost + stepCost(board, q) + extra(q);
      if (c <= budget && c < (best.get(key(q))?.cost ?? Infinity)) {
        best.set(key(q), { cost: c, prev: cur.pos, pos: q });
        open.push({ cost: c, pos: q });
      }
    }
  }
  return best;
}

/** The path from the search root to `to`, root excluded, or null if `to` was not reached. */
export function pathTo(tree: Map<number, PathNode>, to: Pos): Pos[] | null {
  if (!tree.has(key(to))) return null;
  const path: Pos[] = [];
  for (let n = tree.get(key(to)); n?.prev; n = tree.get(key(n.prev))) path.unshift(n.pos);
  return path;
}
