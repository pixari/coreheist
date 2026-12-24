import { inside, key, same, steps, tileAt } from './board.ts';
import { pathTo, searchPaths } from './movement.ts';
import { CLASSES, RULES } from './ruleset.ts';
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
  // A Runner slips past enemies but cannot stop on one.
  const slips = u.cls === 'runner' && !u.carrying;
  const tree = searchPaths(
    v.board, from, u.moveLeft, (p) => barricades.has(key(p)) || (!slips && enemies.has(key(p))),
    (p) => (slips && enemies.has(key(p)) ? RULES.slipCost : 0),
  );
  const out: MoveOption[] = [];
  for (const node of tree.values()) {
    if (same(node.pos, from) || allies.has(key(node.pos)) || enemies.has(key(node.pos))) continue;
    out.push({ to: node.pos, cost: node.cost, path: pathTo(tree, node.pos) ?? [] });
  }
  return out.sort((a, b) => a.to.y - b.to.y || a.to.x - b.to.x);
}

/**
 * Where an own unit on high ground can leap right now, as far as the side knows: free tiles at most
 * `leapRange` steps away that are neither walls nor high ground. Empty when the unit cannot leap.
 */
export function leapOptions(v: MatchView, unitId: string): Pos[] {
  const u = v.units.find((x) => x.id === unitId);
  if (!u?.pos || !u.canLeap) return [];
  const from = u.pos;
  const taken = new Set([
    ...v.barricades.map(key), ...v.enemies.map((e) => key(e.pos)), ...v.decoys.map((d) => key(d.pos)),
    ...v.units.flatMap((a) => (a.pos ? [key(a.pos)] : [])),
  ]);
  const out: Pos[] = [];
  const r = RULES.leapRange;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const p = { x: from.x + dx, y: from.y + dy };
      const d = steps(from, p);
      if (d < 1 || d > r || !inside(v.board, p) || taken.has(key(p))) continue;
      const t = tileAt(v.board, p);
      if (t !== 'wall' && t !== 'high') out.push(p);
    }
  }
  return out;
}

export interface AttackForecast {
  /** Damage the attack deals, unless the target carries a shield the side cannot see. */
  readonly damage: number;
  readonly surprise: boolean;
  readonly aimed: boolean;
  /** The target's health after the hit, never below 0. */
  readonly hpLeft: number;
}

/**
 * What an own unit's attack on a seen enemy would do now, from the view only: the same sum the
 * engine makes (class damage, +1 surprise, +1 Aim). `afterLeap` counts a leap made just before.
 * Null when the side does not see the target or the unit is not on the board.
 */
export function attackForecast(v: MatchView, unitId: string, targetId: string, afterLeap = false): AttackForecast | null {
  const u = v.units.find((x) => x.id === unitId);
  const t = v.enemies.find((e) => e.id === targetId);
  const own = v.turn.own;
  if (!u?.pos || !t || !own) return null;
  const surprise = afterLeap || own.surprise.includes(u.id) || own.marked.includes(t.id);
  const aimed = own.aimed.includes(u.id);
  const damage = CLASSES[u.cls].damage + (surprise ? RULES.surpriseBonus : 0) + (aimed ? RULES.aimBonus : 0);
  return { damage, surprise, aimed, hpLeft: Math.max(0, t.hp - damage) };
}

/**
 * Tiles the enemies the side sees could attack on their next turn: every tile next to a tile each
 * one can reach with its full move, through what the side knows of the board. A guide, not a
 * promise: unseen enemies, cards and hidden barricades are not counted.
 */
export function threatTiles(v: MatchView): Pos[] {
  const out = new Map<number, Pos>();
  const allies = new Set(v.enemies.map((e) => key(e.pos)));
  for (const e of v.enemies) {
    let m = CLASSES[e.cls].move;
    if (e.carrying && e.cls !== 'runner') m = Math.max(1, m - RULES.carrierSlowdown);
    const barricades = new Set(v.barricades.map(key));
    const tree = searchPaths(v.board, e.pos, 2 * m, (p) => barricades.has(key(p)) || (allies.has(key(p)) && !same(p, e.pos)));
    for (const node of tree.values()) {
      for (const q of [node.pos, ...neighbours4(node.pos)]) {
        if (inside(v.board, q) && tileAt(v.board, q) !== 'wall') out.set(key(q), q);
      }
    }
  }
  return [...out.values()].sort((a, b) => a.y - b.y || a.x - b.x);
}

function neighbours4(p: Pos): Pos[] {
  return [{ x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }];
}
