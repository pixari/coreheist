/**
 * The vault itself, built from the map: floor plates, walls of deposit boxes, machines and concrete, cargo crates,
 * flooded floor, consoles, bases, pedestals, and the hall around them with a vault door behind each
 * base. Everything that never moves becomes one geometry (plus one per hall side, which hides when the
 * camera looks from there).
 */
import * as THREE from 'three/webgpu';
import type { Board, Pos, Side, Tile } from '@coreheist/rules';
import { Builder, KIND } from './builder.ts';
import type { Surface } from './builder.ts';
import { lampSpots } from './lightmap.ts';
import type { Lamp } from './lightmap.ts';
import { VAULT } from './shared.ts';

/** Heights: open ground's top is y = 0. */
export const WALL_TOP = 0.86;
export const HIGH_TOP = 0.45;
export const TILE_TOP: Readonly<Record<Tile, number>> = { open: 0, slow: -0.03, wall: WALL_TOP, high: HIGH_TOP, terminal: 0 };

const STEEL: Surface = { color: 0x8b93a0, rough: 0.38, metal: 0.85 };
const DARK: Surface = { color: 0x3a3f49, rough: 0.5, metal: 0.7 };
const TRIM: Surface = { color: 0xc2c8d2, rough: 0.28, metal: 0.95 };
const BRASS: Surface = { color: 0xc79a4a, rough: 0.32, metal: 0.95 };
const CAP: Surface = { color: 0x717a89, rough: 0.5, metal: 0.55 };
const CONCRETE: Surface = { color: 0x8a8c90, rough: 0.9 };
const WARM: Surface = { color: VAULT.lamp, glow: 2.2, kind: KIND.lamp };

const teamLight = (own: boolean, glow = 2): Surface => ({ color: own ? VAULT.own : VAULT.enemy, glow, kind: KIND.lamp });

/** A stable random number for a tile, so a map always looks the same. */
export function chance(x: number, y: number, salt = 0): number {
  let h = (x * 374761393 + y * 668265263 + salt * 974634777) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** The four sides of a tile: where the neighbour is, and the turn that brings +z there. */
const SIDES = [
  { dx: 1, dy: 0, ry: Math.PI / 2 },
  { dx: -1, dy: 0, ry: -Math.PI / 2 },
  { dx: 0, dy: 1, ry: 0 },
  { dx: 0, dy: -1, ry: Math.PI },
] as const;

export interface Vault {
  readonly board: THREE.BufferGeometry;
  /** The flooded tiles' surface; null on a dry map. */
  readonly water: THREE.BufferGeometry | null;
  /** One hall side each: +x, -x, +z, -z. */
  readonly hall: readonly THREE.BufferGeometry[];
  readonly lamps: readonly Lamp[];
}

const linear = (c: number, k: number): [number, number, number] => {
  const l = new THREE.Color(c);
  return [l.r * k, l.g * k, l.b * k];
};

/** Every light of the map, for the painted light. */
export function lampsOf(board: Board, side: Side): Lamp[] {
  const out: Lamp[] = lampSpots(board).map((p) => ({ x: p.x, y: p.y, h: 2.6, reach: 4.6, rgb: linear(VAULT.lamp, 0.62) }));
  board.tiles.forEach((t, i) => {
    if (t === 'terminal') out.push({ x: i % board.width, y: Math.floor(i / board.width), h: 0.8, reach: 2.6, rgb: linear(VAULT.screen, 0.8) });
  });
  for (const s of [0, 1] as const) {
    const c = s === side ? VAULT.own : VAULT.enemy;
    for (const p of board.bases[s]) out.push({ x: p.x, y: p.y, h: 0.7, reach: 2.4, rgb: linear(c, 0.6) });
    const ped = board.pedestals[s];
    out.push({ x: ped.x, y: ped.y, h: 0.9, reach: 2.8, rgb: linear(c, 0.9) });
  }
  return out;
}

function facade(b: Builder, style: number, x: number, y: number): void {
  if (style < 0.5) {
    // Deposit boxes: three rows of steel doors, a brass one here and there.
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const k = chance(x * 7 + c, y * 11 + r, 3);
        const s = k > 0.88 ? BRASS : k > 0.45 ? STEEL : DARK;
        const px = -0.345 + c * 0.23;
        const py = 0.13 + r * 0.2;
        const z = 0.455 + (k > 0.94 ? 0.03 : 0);
        b.quad([px - 0.1, py, z], [px + 0.1, py, z], [px + 0.1, py + 0.17, z], [px - 0.1, py + 0.17, z], s);
        b.quad([px - 0.1, py + 0.17, z], [px + 0.1, py + 0.17, z], [px + 0.1, py + 0.185, z - 0.02], [px - 0.1, py + 0.185, z - 0.02], TRIM);
        b.quad([px + 0.03, py + 0.06, z + 0.012], [px + 0.07, py + 0.06, z + 0.012], [px + 0.07, py + 0.1, z + 0.012], [px + 0.03, py + 0.1, z + 0.012], TRIM);
      }
    }
  } else if (style < 0.78) {
    // Machines: vents and status lights.
    for (let r = 0; r < 5; r++) {
      const py = 0.16 + r * 0.115;
      b.quad([-0.4, py, 0.47], [0.18, py, 0.47], [0.18, py + 0.05, 0.45], [-0.4, py + 0.05, 0.45], DARK);
    }
    for (let r = 0; r < 4; r++) {
      const on = chance(x, y, r + 20);
      const s: Surface = { color: on > 0.7 ? VAULT.lamp : VAULT.screen, glow: on > 0.3 ? 1.8 : 0.3, kind: KIND.screen };
      b.quad([0.27, 0.18 + r * 0.13, 0.462], [0.37, 0.18 + r * 0.13, 0.462], [0.37, 0.22 + r * 0.13, 0.462], [0.27, 0.22 + r * 0.13, 0.462], s);
    }
  } else {
    // Bare concrete with a wall lamp.
    b.quad([-0.44, 0.12, 0.46], [0.44, 0.12, 0.46], [0.44, 0.7, 0.46], [-0.44, 0.7, 0.46], CONCRETE);
    b.quad([-0.2, 0.55, 0.475], [0.2, 0.55, 0.475], [0.2, 0.59, 0.475], [-0.2, 0.59, 0.475], WARM);
  }
}

function wall(b: Builder, board: Board, x: number, y: number, cx: number, cz: number): void {
  const solid = (dx: number, dy: number): boolean => {
    const nx = x + dx;
    const ny = y + dy;
    return nx >= 0 && ny >= 0 && nx < board.width && ny < board.height && board.tiles[ny * board.width + nx] === 'wall';
  };
  const open = SIDES.map((s) => !solid(s.dx, s.dy));
  // Neighbours agree on the material: one look per block of 3 x 3 tiles.
  const style = chance(Math.floor(x / 3), Math.floor(y / 3), 9);
  b.at(cx, 0, cz).slab(1, 0.09, 1, DARK, 0.02, 0, open);
  const inset = (i: number): number => (open[i] ? 0.45 : 0.5);
  const [r, l, f, k] = [inset(0), inset(1), inset(2), inset(3)];
  b.at(cx + (r - l) / 2, 0, cz + (f - k) / 2).slab(r + l, WALL_TOP - 0.1, f + k, style < 0.78 ? { ...DARK, color: 0x2c3038 } : CONCRETE, 0, 0, open);
  SIDES.forEach((s, i) => { if (open[i]) facade(b.at(cx, 0, cz, s.ry), style, x + s.dx * 3, y + s.dy * 3); });
  // The cap overhangs a little, with a bright rim on its open edges.
  b.at(cx, 0, cz).slab(1, 0.1, 1, CAP, 0.03, WALL_TOP - 0.1, open);
  SIDES.forEach((s, i) => {
    if (open[i]) b.at(cx, 0, cz, s.ry).quad([-0.5, WALL_TOP + 0.002, 0.46], [0.5, WALL_TOP + 0.002, 0.46], [0.5, WALL_TOP + 0.002, 0.415], [-0.5, WALL_TOP + 0.002, 0.415], TRIM);
  });
  const top = chance(x, y, 5);
  b.at(cx, 0, cz, top > 0.5 ? Math.PI / 2 : 0);
  if (top < 0.3) {
    b.slab(0.5, 0.05, 0.5, DARK, 0.02, WALL_TOP);
    for (let i = 0; i < 4; i++) b.quad([-0.2, WALL_TOP + 0.053, -0.11 + i * 0.1], [0.2, WALL_TOP + 0.053, -0.11 + i * 0.1], [0.2, WALL_TOP + 0.053, -0.16 + i * 0.1], [-0.2, WALL_TOP + 0.053, -0.16 + i * 0.1], STEEL);
  } else if (top < 0.55) b.slab(0.62, 0.025, 0.62, { ...CAP, color: 0x646b77 }, 0.02, WALL_TOP);
  else if (top < 0.7) {
    b.slab(0.16, 0.09, 0.7, STEEL, 0.03, WALL_TOP);
    b.at(cx + 0.25, 0, cz, 0).slab(0.09, 0.06, 0.7, DARK, 0.02, WALL_TOP);
  }
}

function floor(b: Builder, x: number, y: number, cx: number, cz: number, base: boolean | null): void {
  const k = chance(x, y);
  // A light checker makes tiles easy to count.
  const shade = ((x + y) % 2 ? 0x50555f : 0x5d636e) + (k > 0.8 ? 0x060606 : 0);
  const s: Surface = base === null ? { color: shade, rough: 0.42, metal: 0.55 } : { color: base ? 0x51678a : 0x8a6251, rough: 0.42, metal: 0.45 };
  b.at(cx, 0, cz).slab(0.985, 0.14, 0.985, s, 0.018, -0.14);
  if (base !== null) return;
  if (k < 0.12) {
    // A grate.
    b.slab(0.62, 0.004, 0.62, { color: 0x23262d, rough: 0.8, metal: 0.3 }, 0, 0);
    for (let i = 0; i < 6; i++) b.at(cx, 0, cz - 0.25 + i * 0.1).slab(0.6, 0.014, 0.035, STEEL, 0.004, 0.002);
  } else if (k < 0.24) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.at(cx + sx * 0.4, 0, cz + sz * 0.4).slab(0.06, 0.008, 0.06, TRIM, 0.003);
  }
}

function crate(b: Builder, x: number, y: number, cx: number, cz: number): void {
  const BODY: Surface = { color: chance(x, y, 2) > 0.5 ? 0xb07a35 : 0xa06a34, rough: 0.55, metal: 0.25 };
  const FRAME: Surface = { color: 0x4a3a28, rough: 0.45, metal: 0.6 };
  b.at(cx, 0, cz).slab(0.985, 0.14, 0.985, { color: 0x6a6f79, rough: 0.6, metal: 0.3 }, 0.018, -0.14);
  b.slab(0.84, HIGH_TOP - 0.04, 0.84, BODY, 0.02);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.at(cx + sx * 0.4, 0, cz + sz * 0.4).slab(0.11, HIGH_TOP - 0.02, 0.11, FRAME, 0.015);
  b.at(cx, 0, cz).slab(0.92, 0.05, 0.92, FRAME, 0.02, HIGH_TOP - 0.05);
  b.slab(0.76, 0.012, 0.76, BODY, 0.01, HIGH_TOP - 0.004);
  for (const s of SIDES) {
    b.at(cx, 0, cz, s.ry);
    // A step to climb, and painted arrows: this can be stood on.
    b.at(cx + s.dx * 0.44, 0, cz + s.dy * 0.44, s.ry).slab(0.34, 0.2, 0.1, FRAME, 0.02);
    b.at(cx, 0, cz, s.ry).quad([-0.12, HIGH_TOP + 0.01, 0.34], [0, HIGH_TOP + 0.01, 0.24], [0, HIGH_TOP + 0.01, 0.19], [-0.12, HIGH_TOP + 0.01, 0.29], { color: 0xffd48a, glow: 0.55 });
    b.quad([0, HIGH_TOP + 0.01, 0.24], [0.12, HIGH_TOP + 0.01, 0.34], [0.12, HIGH_TOP + 0.01, 0.29], [0, HIGH_TOP + 0.01, 0.19], { color: 0xffd48a, glow: 0.55 });
  }
}

function water(b: Builder, pool: Builder, board: Board, x: number, y: number, cx: number, cz: number): void {
  const slow = (dx: number, dy: number): boolean => {
    const nx = x + dx;
    const ny = y + dy;
    return nx >= 0 && ny >= 0 && nx < board.width && ny < board.height && board.tiles[ny * board.width + nx] === 'slow';
  };
  pool.at(cx, 0, cz).quad([-0.5, -0.03, 0.5], [0.5, -0.03, 0.5], [0.5, -0.03, -0.5], [-0.5, -0.03, -0.5], { color: 0x0e3d4d, rough: 0.1, metal: 0.3 });
  // A stone rim where the water ends, and broken plates sticking out.
  SIDES.forEach((s) => {
    if (!slow(s.dx, s.dy)) b.at(cx + s.dx * 0.47, 0, cz + s.dy * 0.47, s.ry).slab(1, 0.12, 0.06, { color: 0x5d6470, rough: 0.7, metal: 0.3 }, 0.015, -0.12);
  });
  for (let i = 0; i < 2; i++) {
    const k = chance(x, y, 30 + i);
    b.at(cx - 0.25 + k * 0.5, -0.05, cz + (i ? 0.22 : -0.2), k * 6, 0.12 * (k - 0.5), 0.2 * (k - 0.5)).slab(0.26, 0.05, 0.18, { color: 0x666c78, rough: 0.7, metal: 0.3 }, 0.012);
  }
}

function terminal(b: Builder, cx: number, cz: number): void {
  const S: Surface = { color: VAULT.screen, glow: 2.4, kind: KIND.screen };
  b.at(cx, 0, cz).slab(0.8, 0.03, 0.8, DARK, 0.015);
  for (const s of SIDES) b.at(cx, 0, cz, s.ry).quad([-0.3, 0.034, 0.36], [0.3, 0.034, 0.36], [0.3, 0.034, 0.335], [-0.3, 0.034, 0.335], S);
  b.at(cx, 0, cz - 0.3).slab(0.5, 0.34, 0.16, DARK, 0.03).slab(0.56, 0.05, 0.22, STEEL, 0.015, 0.34);
  // The screens lean back, so they can be seen from above.
  b.at(cx, 0.42, cz - 0.3, 0, -0.6).quad([-0.3, 0, 0], [0.3, 0, 0], [0.3, 0.32, 0], [-0.3, 0.32, 0], S);
  b.at(cx, 0.42, cz - 0.305, Math.PI, 0.6).quad([-0.3, 0, 0], [0.3, 0, 0], [0.3, 0.32, 0], [-0.3, 0.32, 0], { ...S, glow: 1.2 });
}

function pedestal(b: Builder, cx: number, cz: number, own: boolean): void {
  b.at(cx, 0, cz).shape(new THREE.CylinderGeometry(0.46, 0.49, 0.05, 32).translate(0, 0.025, 0), DARK);
  b.shape(new THREE.TorusGeometry(0.43, 0.018, 6, 40).rotateX(Math.PI / 2).translate(0, 0.052, 0), teamLight(own, 3));
  b.shape(new THREE.CylinderGeometry(0.26, 0.36, 0.14, 8).translate(0, 0.12, 0), STEEL);
  b.shape(new THREE.TorusGeometry(0.25, 0.02, 6, 32).rotateX(Math.PI / 2).translate(0, 0.19, 0), teamLight(own, 3));
  for (let i = 0; i < 4; i++) {
    b.at(cx, 0, cz, Math.PI / 4 + (i * Math.PI) / 2).at(cx + Math.cos(Math.PI / 4 + (i * Math.PI) / 2) * 0.37, 0, cz + Math.sin(Math.PI / 4 + (i * Math.PI) / 2) * 0.37, -Math.PI / 4 - (i * Math.PI) / 2).slab(0.1, 0.3, 0.07, TRIM, 0.02);
  }
}

/** Light strips around a base, on the edges that face the rest of the map. */
function baseEdges(b: Builder, tiles: readonly Pos[], own: boolean, wx: (x: number) => number, wz: (y: number) => number): void {
  const inside = new Set(tiles.map((p) => `${p.x},${p.y}`));
  for (const p of tiles) {
    for (const s of SIDES) {
      if (inside.has(`${p.x + s.dx},${p.y + s.dy}`)) continue;
      b.at(wx(p.x), 0, wz(p.y), s.ry).quad([-0.5, 0.005, 0.48], [0.5, 0.005, 0.48], [0.5, 0.005, 0.42], [-0.5, 0.005, 0.42], teamLight(own));
    }
    b.at(wx(p.x), 0, wz(p.y)).shape(new THREE.RingGeometry(0.27, 0.3, 6).rotateX(-Math.PI / 2).translate(0, 0.005, 0), teamLight(own, 0.8));
  }
}

/** The great round door behind a base; it faces +z before it is turned. */
function vaultDoor(b: Builder, x: number, z: number, ry: number, own: boolean): void {
  const put = (geo: THREE.BufferGeometry, s: Surface): void => { b.shape(geo, s); };
  b.at(x, 1.35, z, ry);
  put(new THREE.CylinderGeometry(1.9, 1.9, 0.3, 48).rotateX(Math.PI / 2), DARK);
  put(new THREE.TorusGeometry(1.88, 0.13, 10, 56).translate(0, 0, 0.12), STEEL);
  put(new THREE.TorusGeometry(1.62, 0.035, 8, 56).translate(0, 0, 0.18), teamLight(own, 2.6));
  put(new THREE.CylinderGeometry(1.45, 1.55, 0.18, 48).rotateX(Math.PI / 2).translate(0, 0, 0.22), STEEL);
  put(new THREE.TorusGeometry(1.0, 0.05, 8, 48).translate(0, 0, 0.32), TRIM);
  put(new THREE.CylinderGeometry(0.34, 0.4, 0.2, 24).rotateX(Math.PI / 2).translate(0, 0, 0.38), BRASS);
  put(new THREE.TorusGeometry(0.62, 0.05, 8, 40).translate(0, 0, 0.5), BRASS);
  for (let i = 0; i < 5; i++) put(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 8).translate(0, 0.31, 0).rotateZ((i * Math.PI * 2) / 5).translate(0, 0, 0.5), BRASS);
  for (let i = 0; i < 12; i++) put(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 10).translate(0, 1.36, 0).rotateZ((i * Math.PI) / 6).translate(0, 0, 0.3), TRIM);
  for (let i = 0; i < 16; i++) put(new THREE.SphereGeometry(0.05, 8, 6).translate(0, 1.76, 0.24).rotateZ((i * Math.PI) / 8), TRIM);
}

/** One side of the hall, `wide` long, standing `far` from the middle. */
function hallSide(b: Builder, i: number, wide: number, far: number, door: boolean | null): void {
  const s = SIDES[i] as (typeof SIDES)[number];
  const cx = s.dx * far;
  const cz = s.dy * far;
  // The wall looks inwards.
  const ry = s.ry + Math.PI;
  const along = (k: number, out = 0): [number, number] => [cx + Math.cos(ry) * k + Math.sin(ry) * out, cz - Math.sin(ry) * k + Math.cos(ry) * out];
  const H = 2.7;
  const [wx, wz] = along(0, -0.2);
  b.at(wx, -0.6, wz, ry).slab(wide, H + 0.6, 0.4, { color: 0x4a4f59, rough: 0.75, metal: 0.3 }, 0.05);
  const bays = Math.floor(wide / 2);
  for (let k = 0; k <= bays; k++) {
    const at = (k - bays / 2) * (wide / bays);
    if (door !== null && Math.abs(at) < 2.1) continue;
    const [px, pz] = along(at, 0.05);
    b.at(px, -0.6, pz, ry).slab(0.3, H + 0.68, 0.34, STEEL, 0.04);
    if (k < bays) {
      const mid = at + wide / bays / 2;
      if (door !== null && Math.abs(mid) < 2.4) continue;
      const [qx, qz] = along(mid, 0.02);
      // Rows of deposit boxes between the pillars, and a lamp above.
      b.at(qx, 0, qz, ry);
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const v = chance(k * 9 + c, r + i * 31, 40);
          const X = -0.6 + c * 0.4;
          const Y = 0.1 + r * 0.42;
          b.quad([X - 0.18, Y, 0.02], [X + 0.18, Y, 0.02], [X + 0.18, Y + 0.38, 0.02], [X - 0.18, Y + 0.38, 0.02], v > 0.9 ? BRASS : v > 0.4 ? STEEL : DARK);
          b.quad([X + 0.06, Y + 0.14, 0.04], [X + 0.13, Y + 0.14, 0.04], [X + 0.13, Y + 0.24, 0.04], [X + 0.06, Y + 0.24, 0.04], TRIM);
        }
      }
      b.quad([-0.5, 2.05, 0.05], [0.5, 2.05, 0.05], [0.5, 2.13, 0.05], [-0.5, 2.13, 0.05], WARM);
    }
  }
  if (door !== null) {
    const [dx, dz] = along(0, 0.1);
    vaultDoor(b, dx, dz, ry, door);
  }
}

export function buildVault(board: Board, side: Side): Vault {
  const { width: w, height: h } = board;
  const wx = (x: number): number => x - (w - 1) / 2;
  const wz = (y: number): number => y - (h - 1) / 2;
  const b = new Builder();
  const pool = new Builder();
  const baseOf = (x: number, y: number): boolean | null => {
    const i = board.bases.findIndex((t) => t.some((p) => p.x === x && p.y === y));
    return i === -1 ? null : i === side;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = board.tiles[y * w + x] as Tile;
      const cx = wx(x);
      const cz = wz(y);
      if (t === 'wall') wall(b, board, x, y, cx, cz);
      else if (t === 'high') crate(b, x, y, cx, cz);
      else if (t === 'slow') water(b, pool, board, x, y, cx, cz);
      else {
        floor(b, x, y, cx, cz, baseOf(x, y));
        if (t === 'terminal') terminal(b, cx, cz);
      }
    }
  }
  for (const s of [0, 1] as const) {
    baseEdges(b, board.bases[s], s === side, wx, wz);
    pedestal(b, wx(board.pedestals[s].x), wz(board.pedestals[s].y), s === side);
  }
  for (const p of board.lane) b.at(wx(p.x), 0, wz(p.y)).quad([-0.45, 0.005, 0.1], [0.45, 0.005, 0.1], [0.45, 0.005, -0.1], [-0.45, 0.005, -0.1], { color: 0xffffff, glow: 0.4 });
  // The platform the map stands on, with a line of light around it, and the hall's floor below.
  b.at(0, 0, 0).slab(w + 0.5, 0.42, h + 0.5, DARK, 0.05, -0.56);
  for (const s of SIDES) {
    const long = s.dx ? h : w;
    const far = (s.dx ? w : h) / 2 + 0.255;
    b.at(s.dx * far, 0, s.dy * far, s.ry).quad([-long / 2, -0.28, 0], [long / 2, -0.28, 0], [long / 2, -0.23, 0], [-long / 2, -0.23, 0], { color: 0x9fc4ff, glow: 1.1, kind: KIND.lamp });
  }
  for (let x = -Math.ceil(w / 4) - 5; x <= Math.ceil(w / 4) + 5; x++) {
    for (let y = -Math.ceil(h / 4) - 4; y <= Math.ceil(h / 4) + 4; y++) {
      // Nobody sees the floor under the platform.
      if (Math.abs(x * 2) + 1 < w / 2 && Math.abs(y * 2) + 1 < h / 2) continue;
      b.at(x * 2, 0, y * 2).slab(1.97, 0.1, 1.97, { color: 0x3b4049, rough: 0.35, metal: 0.5 }, 0.02, -0.7);
    }
  }
  // Bases sit at the left and right ends of a map: the doors are there.
  const left = (board.bases[side][0]?.x ?? 0) < w / 2;
  const halls = SIDES.map((_, i) => {
    const hb = new Builder();
    const [long, far] = i < 2 ? [h + 5, w / 2 + 2.4] : [w + 5, h / 2 + 2.4];
    hallSide(hb, i, long, far, i === 0 ? !left : i === 1 ? left : null);
    return hb.build();
  });
  return { board: b.build(), water: pool.triangles ? pool.build() : null, hall: halls, lamps: lampsOf(board, side) };
}
