import { disjointRoutes, MapError, parseBoard, steps } from './board.ts';
import { int, next, seedRng } from './rng.ts';
import type { RngState } from './rng.ts';
import type { Pos } from './types.ts';

/** Generated maps are named `gen-<seed>`: the name is enough to rebuild the same map anywhere. */
export const GENERATED_PREFIX = 'gen-';

export function isGenerated(name: string): boolean {
  return /^gen-\d+$/.test(name);
}

const W = 17;
const H = 11;
const BASE: readonly Pos[] = [{ x: 1, y: 4 }, { x: 1, y: 5 }, { x: 1, y: 6 }];
const PEDESTAL: Pos = { x: 6, y: 5 };

/** Wall pieces, as offsets from an anchor. */
const PIECES: readonly (readonly Pos[])[] = [
  [{ x: 0, y: 0 }, { x: 1, y: 0 }],
  [{ x: 0, y: 0 }, { x: 0, y: 1 }],
  [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }],
  [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }],
  [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
  [{ x: 0, y: 0 }],
];

/**
 * A map for seed `seed`: 17 × 11, mirrored through the centre, bases and pedestals where the
 * hand-made maps have them, three disjoint routes to each pedestal, every free tile reachable, two
 * crates (`^`) and a terminal on each flank, some slow ground. Deterministic: same seed, same map.
 */
export function generateMap(seed: number): string[] {
  const rng = seedRng(seed ^ 0x6d2b79f5);
  for (let attempt = 0; attempt < 400; attempt++) {
    const rows = candidate(rng);
    if (acceptable(rows)) return rows;
  }
  throw new MapError(`no valid map for seed ${seed}`);
}

function candidate(rng: RngState): string[] {
  const g: string[][] = Array.from({ length: H }, () => Array<string>(W).fill('.'));
  const mirror = (p: Pos): Pos => ({ x: W - 1 - p.x, y: H - 1 - p.y });
  const set = (p: Pos, c: string, m: string = c): void => {
    const q = mirror(p);
    const row = g[p.y];
    const mrow = g[q.y];
    if (row) row[p.x] = c;
    if (mrow) mrow[q.x] = m;
  };
  const get = (p: Pos): string => g[p.y]?.[p.x] ?? '#';
  const reserved = (p: Pos): boolean =>
    [...BASE, PEDESTAL].some((r) => steps(r, p) <= 1 || steps(mirror(r), p) <= 1) || p.x === 0 && p.y >= 3 && p.y <= 7;
  // Walls: pieces on the left half (and the centre column's top half), mirrored.
  const target = 26 + int(rng, 12);
  let walls = 0;
  for (let i = 0; i < 200 && walls < target; i++) {
    const piece = PIECES[int(rng, PIECES.length)] ?? [];
    const at = { x: 1 + int(rng, 8), y: int(rng, H) };
    const cells = piece.map((o) => ({ x: at.x + o.x, y: at.y + o.y }));
    if (cells.some((c) => c.x < 0 || c.x > 8 || c.y < 0 || c.y >= H || (c.x === 8 && c.y > 5) || reserved(c) || get(c) !== '.')) continue;
    for (const c of cells) set(c, '#');
    walls += cells.length * 2;
  }
  // Slow ground in small patches.
  for (let i = 0; i < 6 + int(rng, 5); i++) {
    const p = { x: int(rng, 9), y: int(rng, H) };
    if (!reserved(p) && get(p) === '.' && !(p.x === 8 && p.y > 5)) set(p, '~');
  }
  // Flanks: one terminal and a crate near it, in the top or bottom rows of the left half.
  const top = next(rng) < 0.5;
  const fy = top ? int(rng, 2) : H - 1 - int(rng, 2);
  const tx = 4 + int(rng, 4);
  set({ x: tx, y: fy }, 'T');
  set({ x: tx + 1 > 8 ? tx - 1 : tx + 1, y: fy }, '^');
  // A second crate somewhere in the middle third.
  for (let i = 0; i < 20; i++) {
    const p = { x: 3 + int(rng, 6), y: int(rng, H) };
    if (!reserved(p) && get(p) === '.' && !(p.x === 8 && p.y >= 5)) {
      set(p, '^');
      break;
    }
  }
  for (const b of BASE) set(b, 'A', 'B');
  set(PEDESTAL, 'a', 'b');
  return g.map((r) => r.join(''));
}

function acceptable(rows: string[]): boolean {
  let board;
  try {
    board = parseBoard(rows);
  } catch {
    return false;
  }
  // Every free tile reachable from the base.
  const free = (p: Pos): boolean => (rows[p.y]?.[p.x] ?? '#') !== '#';
  const start = BASE[1] as Pos;
  const seen = new Set([start.y * W + start.x]);
  const stack = [start];
  while (stack.length) {
    const p = stack.pop() as Pos;
    for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      const q = { x: p.x + d.x, y: p.y + d.y };
      if (q.x < 0 || q.y < 0 || q.x >= W || q.y >= H || !free(q) || seen.has(q.y * W + q.x)) continue;
      seen.add(q.y * W + q.x);
      stack.push(q);
    }
  }
  const total = rows.join('').split('').filter((c) => c !== '#').length;
  if (seen.size !== total) return false;
  // Not too open, not too closed: four routes is the cap of the measure, three is the minimum.
  return disjointRoutes(board, start, board.pedestals[1]) >= 3;
}
