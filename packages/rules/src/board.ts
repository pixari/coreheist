import { isCatalogMap, MAPS } from './maps.ts';
import type { Board, Modifier, Pos, Tile } from './types.ts';

export const DIRS: readonly Pos[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export const key = (p: Pos): number => p.y * 1000 + p.x;
export const same = (a: Pos, b: Pos): boolean => a.x === b.x && a.y === b.y;
export const steps = (a: Pos, b: Pos): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function inside(board: Board, p: Pos): boolean {
  return p.x >= 0 && p.y >= 0 && p.x < board.width && p.y < board.height;
}

export function tileAt(board: Board, p: Pos): Tile {
  return board.tiles[p.y * board.width + p.x] ?? 'wall';
}

export function neighbours(board: Board, p: Pos): Pos[] {
  return DIRS.map((d) => ({ x: p.x + d.x, y: p.y + d.y })).filter((q) => inside(board, q));
}

const MIRROR: Readonly<Record<string, string>> = { '.': '.', '~': '~', '#': '#', '^': '^', T: 'T', A: 'B', B: 'A', a: 'b', b: 'a' };

export class MapError extends Error {}

/** Parses a map (catalog id or rows) and checks that it is fair: mirrored, with three routes per side. */
export function parseBoard(map: string | readonly string[], modifier: Modifier = 'none'): Board {
  const rows = typeof map === 'string' ? (isCatalogMap(map) ? MAPS[map] : undefined) : map;
  if (!rows) throw new MapError(`unknown map ${String(map)}`);
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const tiles: Tile[] = [];
  const bases: [Pos[], Pos[]] = [[], []];
  const pedestals: (Pos | undefined)[] = [undefined, undefined];
  rows.forEach((row, y) => {
    if (row.length !== width) throw new MapError('rows of different lengths');
    [...row].forEach((c, x) => {
      const mirrored = rows[height - 1 - y]?.[width - 1 - x];
      if (MIRROR[c] === undefined) throw new MapError(`unknown tile '${c}'`);
      if (MIRROR[c] !== mirrored) throw new MapError(`map is not mirrored at ${x},${y}`);
      tiles.push(c === '#' ? 'wall' : c === '~' ? 'slow' : c === '^' ? 'high' : c === 'T' ? 'terminal' : 'open');
      if (c === 'A') bases[0].push({ x, y });
      if (c === 'B') bases[1].push({ x, y });
      if (c === 'a') pedestals[0] = { x, y };
      if (c === 'b') pedestals[1] = { x, y };
    });
  });
  const [p0, p1] = pedestals;
  if (!p0 || !p1) throw new MapError('missing pedestal');
  if (bases[0].length !== 3) throw new MapError('a base has three tiles');
  const mid = Math.floor(height / 2);
  const lane: Pos[] = [];
  if (modifier === 'lane') {
    for (let x = 0; x < width; x++) if (rows[mid]?.[x] !== '#') lane.push({ x, y: mid });
  }
  const board: Board = { width, height, tiles, bases, pedestals: [p0, p1], lane };
  for (const side of [0, 1] as const) {
    const from = bases[side][1] ?? bases[side][0];
    if (from && disjointRoutes(board, from, board.pedestals[side === 0 ? 1 : 0]) < 3) {
      throw new MapError('fewer than three disjoint routes to the enemy pedestal');
    }
  }
  return board;
}

/** Number of vertex-disjoint paths from a to b (unit-capacity max flow on split tiles), capped at 4. */
export function disjointRoutes(board: Board, a: Pos, b: Pos): number {
  const n = board.width * board.height;
  const inNode = (p: Pos) => 2 * (p.y * board.width + p.x);
  const outNode = (p: Pos) => inNode(p) + 1;
  const cap = new Map<number, number>();
  const adj: number[][] = Array.from({ length: 2 * n }, () => []);
  const edge = (u: number, v: number, c: number) => {
    const k = u * 2 * n + v;
    if (!cap.has(k)) {
      adj[u]?.push(v);
      adj[v]?.push(u);
    }
    cap.set(k, (cap.get(k) ?? 0) + c);
  };
  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      const p = { x, y };
      if (tileAt(board, p) === 'wall') continue;
      edge(inNode(p), outNode(p), same(p, a) || same(p, b) ? 99 : 1);
      for (const q of neighbours(board, p)) if (tileAt(board, q) !== 'wall') edge(outNode(p), inNode(q), 1);
    }
  }
  const s = inNode(a);
  const t = outNode(b);
  let flow = 0;
  while (flow < 4) {
    const prev = new Map<number, number>([[s, -1]]);
    const queue = [s];
    while (queue.length && !prev.has(t)) {
      const u = queue.shift() as number;
      for (const v of adj[u] ?? []) {
        if (!prev.has(v) && (cap.get(u * 2 * n + v) ?? 0) > 0) {
          prev.set(v, u);
          queue.push(v);
        }
      }
    }
    if (!prev.has(t)) break;
    for (let v = t; v !== s; ) {
      const u = prev.get(v) as number;
      cap.set(u * 2 * n + v, (cap.get(u * 2 * n + v) ?? 0) - 1);
      cap.set(v * 2 * n + u, (cap.get(v * 2 * n + u) ?? 0) + 1);
      v = u;
    }
    flow++;
  }
  return flow;
}

/**
 * True when the segment between the centres of a and b passes through the interior of tile c.
 * Liang–Barsky clipping against the tile square; a positive clipped length means the interior is crossed,
 * so a segment that only touches a corner does not count.
 */
export function crosses(a: Pos, b: Pos, c: Pos): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q > 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  const ok =
    clip(-dx, a.x - (c.x - 0.5)) &&
    clip(dx, c.x + 0.5 - a.x) &&
    clip(-dy, a.y - (c.y - 0.5)) &&
    clip(dy, c.y + 0.5 - a.y);
  return ok && t1 - t0 > 1e-9;
}
