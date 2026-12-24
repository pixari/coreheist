/**
 * The vault's painted light: how much lamp, screen and base light reaches each point of the floor,
 * with walls casting soft shadows, and how much a point is closed in by walls (contact shade).
 * Pure: computed once per map, tested in Node, turned into a texture by `shared.ts`.
 */
import type { Board, Pos, Tile } from '@coreheist/rules';

/** The board textures cover this many tiles each way; the map sits in the middle. */
export const SPAN = 24;
/** Points per tile. */
export const DENSITY = 10;

export interface Lamp {
  /** Tile coordinates: the centre of tile (3, 2) is x = 3, y = 2. */
  readonly x: number;
  readonly y: number;
  /** Height above the ground, in tiles. */
  readonly h: number;
  readonly reach: number;
  /** Linear colour times strength. */
  readonly rgb: readonly [number, number, number];
}

export interface LightMap {
  readonly size: number;
  /** Red, green, blue light and openness (1 in the open, lower next to walls), row by row. */
  readonly data: Float32Array;
}

/** Tiles between the edge of the textures and the map. */
export const margin = (cells: number): number => (SPAN - cells) >> 1;

const TALL = 0.86;
const LOW = 0.45;
const heightOf = (t: Tile | undefined): number => (t === 'wall' ? TALL : t === 'high' ? LOW : 0);

/** How much of a lamp's light reaches a ground point: 1 free, 0 behind a wall, between at the edges. */
export function reaches(board: Board, lamp: Lamp, x: number, y: number, from = 0): number {
  const dx = lamp.x - x;
  const dy = lamp.y - y;
  const d = Math.hypot(dx, dy);
  const n = Math.max(1, Math.ceil(d / 0.12));
  const own = tileAt(board, x, y);
  let free = 1;
  for (let i = 1; i < n; i++) {
    const k = i / n;
    const px = x + dx * k;
    const py = y + dy * k;
    if (Math.round(px) === Math.round(x) && Math.round(py) === Math.round(y) && own !== undefined) continue;
    const over = heightOf(tileAt(board, px, py)) - (from + (lamp.h - from) * k);
    // The deeper the ray passes under a wall's top, the darker: a cheap soft edge.
    if (over > 0) free = Math.min(free, 1 - Math.min(1, over / 0.3));
    if (free <= 0) return 0;
  }
  return free;
}

function tileAt(b: Board, x: number, y: number): Tile | undefined {
  const tx = Math.round(x);
  const ty = Math.round(y);
  return tx < 0 || ty < 0 || tx >= b.width || ty >= b.height ? undefined : b.tiles[ty * b.width + tx];
}

/** How open a ground point is: walls and crates close by darken it. */
export function openness(board: Board, x: number, y: number): number {
  const own = heightOf(tileAt(board, x, y));
  let shade = 0;
  for (let ty = Math.round(y) - 1; ty <= Math.round(y) + 1; ty++) {
    for (let tx = Math.round(x) - 1; tx <= Math.round(x) + 1; tx++) {
      const h = heightOf(tileAt(board, tx, ty)) - own;
      if (h <= 0) continue;
      const gap = Math.hypot(Math.max(0, Math.abs(x - tx) - 0.5), Math.max(0, Math.abs(y - ty) - 0.5));
      shade = Math.max(shade, Math.min(1, h * 1.2) * Math.max(0, 1 - gap / 0.55) ** 2);
    }
  }
  return 1 - 0.62 * shade;
}

export function bakeLight(board: Board, lamps: readonly Lamp[]): LightMap {
  const size = SPAN * DENSITY;
  const data = new Float32Array(size * size * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 1;
  const mx = margin(board.width);
  const my = margin(board.height);
  // Two tiles around the map get light too: the hall's floor.
  for (let j = (my - 2) * DENSITY; j < (my + board.height + 2) * DENSITY; j++) {
    for (let i = (mx - 2) * DENSITY; i < (mx + board.width + 2) * DENSITY; i++) {
      const x = (i + 0.5) / DENSITY - mx - 0.5;
      const y = (j + 0.5) / DENSITY - my - 0.5;
      const o = (j * size + i) * 4;
      const top = heightOf(tileAt(board, x, y));
      for (const l of lamps) {
        const d = Math.hypot(l.x - x, l.y - y) / l.reach;
        if (d >= 1) continue;
        const k = (1 - d * d) ** 2 * reaches(board, l, x, y, top);
        for (let c = 0; c < 3; c++) data[o + c] = (data[o + c] as number) + (l.rgb[c] as number) * k;
      }
      data[o + 3] = openness(board, x, y);
    }
  }
  return { size, data };
}

/** Ceiling lamps hang over open ground, spread evenly: the first open tile near each point of a loose grid. */
export function lampSpots(board: Board): Pos[] {
  const out: Pos[] = [];
  for (let gy = 1.5, row = 0; gy < board.height; gy += 4, row++) {
    for (let gx = 2 + (row % 2) * 2.5; gx < board.width; gx += 5) {
      let best: Pos | null = null;
      let far = 2.6;
      for (let y = 0; y < board.height; y++) {
        for (let x = 0; x < board.width; x++) {
          const t = board.tiles[y * board.width + x];
          const d = Math.hypot(x - gx, y - gy);
          if ((t === 'open' || t === 'slow') && d < far) { best = { x, y }; far = d; }
        }
      }
      if (best && !out.some((p) => Math.hypot(p.x - (best as Pos).x, p.y - (best as Pos).y) < 2.5)) out.push(best);
    }
  }
  return out;
}
