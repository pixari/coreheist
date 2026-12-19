import { crosses, inside, key, same, steps, tileAt } from './board.ts';
import { CLASSES, RULES } from './ruleset.ts';
import type { Decoy, MatchState, Pos, Side, Unit } from './types.ts';
import { other } from './types.ts';

export function isBarricade(state: MatchState, p: Pos): boolean {
  return state.barricades.some((b) => b.tiles.some((t) => same(t, p)));
}

export function isSmoke(state: MatchState, p: Pos): boolean {
  return state.smoke.some((s) => s.tiles.some((t) => same(t, p)));
}

export function blocksSight(state: MatchState, p: Pos): boolean {
  return tileAt(state.board, p) === 'wall' || isBarricade(state, p) || isSmoke(state, p);
}

export function onHigh(state: MatchState, unit: Unit): boolean {
  return unit.pos !== null && tileAt(state.board, unit.pos) === 'high';
}

export function sightRange(state: MatchState, unit: Unit): number {
  const base = CLASSES[unit.cls].sight + (onHigh(state, unit) ? RULES.highSightBonus : 0);
  return Math.max(1, state.modifier === 'thickFog' || state.modifier === 'night' ? base - 1 : base);
}

/** Whether sight runs from `from` to `to`; with `overWalls`, only smoke and barricades block it. */
export function lineOfSight(state: MatchState, from: Pos, to: Pos, overWalls = false): boolean {
  const minX = Math.min(from.x, to.x);
  const maxX = Math.max(from.x, to.x);
  const minY = Math.min(from.y, to.y);
  const maxY = Math.max(from.y, to.y);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const c = { x, y };
      if (same(c, from) || same(c, to)) continue;
      const blocks = overWalls ? isBarricade(state, c) || isSmoke(state, c) : blocksSight(state, c);
      if (blocks && crosses(from, to, c)) return false;
    }
  }
  return true;
}

export function tilesSeenBy(state: MatchState, unit: Unit): Pos[] {
  if (!unit.pos) return [];
  const r = sightRange(state, unit);
  const high = onHigh(state, unit);
  const out: Pos[] = [];
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -(r - Math.abs(dy)); dx <= r - Math.abs(dy); dx++) {
      const p = { x: unit.pos.x + dx, y: unit.pos.y + dy };
      if (!inside(state.board, p)) continue;
      // Sight over walls runs both ways between high ground and the ground.
      const overWalls = high || tileAt(state.board, p) === 'high';
      if (lineOfSight(state, unit.pos, p, overWalls)) out.push(p);
    }
  }
  return out;
}

/** Keys of every tile the side sees (its units' sight plus its scans this turn). */
export function seenTiles(state: MatchState, side: Side): Set<number> {
  const seen = new Set<number>();
  for (const u of state.units) {
    if (u.side === side && u.pos) for (const p of tilesSeenBy(state, u)) seen.add(key(p));
  }
  if (state.turn.side === side) for (const p of state.turn.scan) seen.add(key(p));
  return seen;
}

function adjacentToSide(state: MatchState, side: Side, p: Pos): boolean {
  return state.units.some((u) => u.side === side && u.pos !== null && steps(u.pos, p) === 1);
}

/** Whether `side` sees enemy unit `u`, given the tiles it sees. */
export function seesUnit(state: MatchState, side: Side, u: Unit, seen: Set<number>): boolean {
  if (!u.pos || u.side === side) return false;
  if (u.carrying && state.variant === 'B' && state.turnNumber[side] >= RULES.alarmRevealTurn) return true;
  if (u.exposedUntil !== null) return true;
  if (u.silentUntil !== null && !adjacentToSide(state, side, u.pos)) return false;
  return seen.has(key(u.pos));
}

export function visibleEnemies(state: MatchState, side: Side, seen = seenTiles(state, side)): Unit[] {
  return state.units.filter((u) => seesUnit(state, side, u, seen));
}

export function visibleDecoys(state: MatchState, side: Side, seen = seenTiles(state, side)): Decoy[] {
  return state.decoys.filter((d) => d.side === other(side) && seen.has(key(d.pos)));
}
