import { key, same } from './board.ts';
import { pathTo, searchPaths } from './movement.ts';
import type { Pos } from './types.ts';
import type { MatchView } from './view.ts';

export interface MoveOption {
  readonly to: Pos;
  /** Half-steps the move costs. */
  readonly cost: number;
  /** Tiles walked, start excluded, end included. */
  readonly path: readonly Pos[];
}

/**
 * Where an own unit can move right now, as far as the side knows. Computed from the view only, so
 * the client and the bots offer exactly the same choices. A move may still stop early on a hidden
 * enemy; the engine decides.
 */
export function moveOptions(v: MatchView, unitId: string): MoveOption[] {
  const u = v.units.find((x) => x.id === unitId);
  if (!u?.pos || u.moveLeft <= 0) return [];
  const from = u.pos;
  const barricades = new Set(v.barricades.map(key));
  const enemies = new Set(v.enemies.map((e) => key(e.pos)));
  const allies = new Set(v.units.filter((a) => a.id !== unitId && a.pos).map((a) => key(a.pos as Pos)));
  const tree = searchPaths(v.board, from, u.moveLeft, (p) => barricades.has(key(p)) || enemies.has(key(p)));
  const out: MoveOption[] = [];
  for (const node of tree.values()) {
    if (same(node.pos, from) || allies.has(key(node.pos))) continue;
    out.push({ to: node.pos, cost: node.cost, path: pathTo(tree, node.pos) ?? [] });
  }
  return out.sort((a, b) => a.to.y - b.to.y || a.to.x - b.to.x);
}
