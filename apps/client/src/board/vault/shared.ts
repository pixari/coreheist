/**
 * What every vault material reads: the map's painted light, the fog of war, the flash of an explosion,
 * the alarm. They are textures and uniforms shared by all materials, so changing one redraws nothing.
 */
import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import {
  abs, atan, attribute, cameraPosition, cameraViewMatrix, clamp, dot, float, Fn, fract, mix, normalGeometry, normalWorld, normalWorldGeometry, output, positionWorld, pow, sin, smoothstep, step, texture, time, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import type { Board, Pos } from '@coreheist/rules';
import { colour } from '../../ui/tokens.ts';
import { DENSITY, margin, SPAN } from './lightmap.ts';
import type { LightMap } from './lightmap.ts';

/** The vault's colours, all from the design tokens. */
export const VAULT = {
  own: colour('own'),
  enemy: colour('enemy'),
  screen: colour('screen'),
  move: colour('move'),
  leap: colour('leap'),
  attack: colour('attack'),
  pass: colour('pass'),
  target: colour('target'),
  goal: colour('goal'),
  flash: colour('flash'),
  mine: colour('mine'),
  lamp: colour('lamp'),
  background: colour('background'),
  night: colour('night'),
} as const;

/** Builds a value once, on first use. */
export function once<T>(make: () => T): () => T {
  let v: T | undefined;
  return () => (v ??= make());
}

/** Builds one value per key, on first use. */
export function keyed<K, T>(make: (k: K) => T): (k: K) => T {
  const m = new Map<K, T>();
  return (k) => {
    let v = m.get(k);
    if (v === undefined) {
      v = make(k);
      m.set(k, v);
    }
    return v;
  };
}

// ---------------------------------------------------------------- textures

/** Tiling noise: red broad stains, green fine grain, blue and alpha the slope of the surface (0.5 is flat). */
function noiseTexture(): THREE.DataTexture {
  const n = 256;
  let s = 9176;
  const rand = (): number => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const layer = (cells: number): Float32Array => {
    const g = Float32Array.from({ length: cells * cells }, rand);
    const out = new Float32Array(n * n);
    const ease = (t: number): number => t * t * (3 - 2 * t);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * cells;
        const fy = (y / n) * cells;
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        const at = (a: number, b: number): number => g[(b % cells) * cells + (a % cells)] as number;
        const u = ease(fx - ix);
        const v = ease(fy - iy);
        out[y * n + x] = (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v;
      }
    }
    return out;
  };
  const [a, b, c, d] = [layer(6), layer(14), layer(40), layer(110)] as [Float32Array, Float32Array, Float32Array, Float32Array];
  const broad = a.map((v, i) => v * 0.55 + (b[i] as number) * 0.3 + (c[i] as number) * 0.15);
  const fine = c.map((v, i) => v * 0.65 + (d[i] as number) * 0.35);
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const right = y * n + ((x + 1) % n);
      const down = ((y + 1) % n) * n + x;
      const high = (k: number): number => (broad[k] as number) * 0.6 + (fine[k] as number) * 0.4;
      data[i * 4] = (broad[i] as number) * 255;
      data[i * 4 + 1] = (fine[i] as number) * 255;
      data[i * 4 + 2] = Math.max(0, Math.min(255, 128 + (high(i) - high(right)) * 700));
      data[i * 4 + 3] = Math.max(0, Math.min(255, 128 + (high(i) - high(down)) * 700));
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
export const noise = once(noiseTexture);

const lightSize = SPAN * DENSITY;
export const lightTex = once(() => {
  const t = new THREE.DataTexture(new Uint16Array(lightSize * lightSize * 4), lightSize, lightSize, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
});

/** One texel per tile: red seen, green threatened, blue the own reach. Eased over time. */
export const tileTex = once(() => {
  const t = new THREE.DataTexture(new Uint8Array(SPAN * SPAN * 4), SPAN, SPAN);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
});

// ---------------------------------------------------------------- uniforms

/** A fixed colour, as three linear numbers for a shader. */
export const rgb = (hex: number) => {
  const c = new THREE.Color(hex);
  return vec3(c.r, c.g, c.b);
};

/** Adds to a world position (x, z) to get tiles from the corner of the board textures. */
const origin = uniform(new THREE.Vector2(SPAN / 2, SPAN / 2));
/** 0 at rest, 1 in full alarm; and its colour. */
export const alarm = uniform(0);
export const alarmColour = uniform(new THREE.Vector3(1, 0.05, 0.1));
/** Strength of the painted light: lower at night. */
export const lampPower = uniform(1);
/** How dark the unseen part is drawn. */
export const veil = uniform(0.58);
/** Two moving lights without real lights: explosions, the core. xyz place, w reach. */
export const flashes = [0, 1].map(() => ({ at: uniform(new THREE.Vector4(0, 0, 0, 1)), colour: uniform(new THREE.Vector3()) }));

export function setLight(board: Board, map: LightMap): void {
  const data = lightTex().image.data as unknown as Uint16Array;
  for (let i = 0; i < data.length; i++) data[i] = THREE.DataUtils.toHalfFloat(map.data[i] as number);
  lightTex().needsUpdate = true;
  origin.value.set(margin(board.width) + board.width / 2, margin(board.height) + board.height / 2);
}

/** The fog of war and the threatened tiles, eased towards what the view says. */
export class TileField {
  readonly #now = new Float32Array(SPAN * SPAN * 4);
  readonly #goal = new Float32Array(SPAN * SPAN * 4);
  #mx = 0;
  #my = 0;
  #moving = false;

  reset(board: Board): void {
    this.#mx = margin(board.width);
    this.#my = margin(board.height);
    this.#now.fill(0);
    this.#goal.fill(0);
    this.#moving = true;
  }

  /** `channel`: 0 seen, 1 threatened, 2 own reach. */
  set(channel: 0 | 1 | 2, tiles: readonly Pos[]): void {
    for (let i = channel; i < this.#goal.length; i += 4) this.#goal[i] = 0;
    for (const p of tiles) this.#goal[((p.y + this.#my) * SPAN + p.x + this.#mx) * 4 + channel] = 1;
    this.#moving = true;
  }

  /** Returns whether anything is still changing. */
  tick(dt: number): boolean {
    if (!this.#moving) return false;
    const k = 1 - Math.exp(-dt / 110);
    const data = tileTex().image.data as unknown as Uint8Array;
    let moving = false;
    for (let i = 0; i < this.#now.length; i++) {
      const gap = (this.#goal[i] as number) - (this.#now[i] as number);
      if (gap === 0) continue;
      this.#now[i] = Math.abs(gap) < 0.01 ? (this.#goal[i] as number) : (this.#now[i] as number) + gap * k;
      moving = true;
    }
    for (let i = 0; i < data.length; i++) data[i] = Math.round((this.#now[i] as number) * 255);
    tileTex().needsUpdate = true;
    this.#moving = moving;
    return moving;
  }
}

// ---------------------------------------------------------------- material pieces

/** The painted light at a point; `lean` samples a little in front of a wall instead of inside it. */
export const boardUv = (lean: number) => positionWorld.xz.add(normalWorldGeometry.xz.mul(lean)).add(origin).div(SPAN);

/** Pulls the soft step between two tiles to their border, so areas follow the grid with round corners. */
const crisp = (at: Node<'vec2'>) => {
  const p = at.mul(SPAN).sub(0.5);
  const cell = p.floor();
  return cell.add(clamp(p.sub(cell).sub(0.5).mul(2.6).add(0.5), 0, 1)).add(0.5).div(SPAN);
};

export const flashLight = Fn(() => {
  let sum = vec3(0);
  for (const f of flashes) {
    const to = f.at.xyz.sub(positionWorld);
    const near = clamp(float(1).sub(dot(to, to).div(f.at.w.mul(f.at.w))), 0, 1);
    const facing = clamp(dot(normalWorld, to.normalize()).mul(0.6).add(0.4), 0, 1);
    sum = sum.add(f.colour.mul(near.mul(near)).mul(facing)) as typeof sum;
  }
  return sum;
});

const luma = (c: Node<'vec3'>) => dot(c, vec3(0.3, 0.55, 0.15));

/**
 * What steel and water reflect: a dark room with two long lamps overhead, blue light from one end and
 * orange from the other. Computed instead of sampled, because a reflection map costs a phone more than
 * everything else on the board.
 */
export const reflection = Fn(([n, rough]: [Node<'vec3'>, Node<'float'>]) => {
  const r = positionWorld.sub(cameraPosition).normalize().reflect(n);
  const blur = rough.mul(0.75).add(0.06);
  const lamp = (at: number) => smoothstep(blur.add(0.08), 0, abs(r.z.sub(at))).mul(smoothstep(0.25, 0.7, r.y));
  const lamps = vec3(1, 0.86, 0.7).mul(lamp(0.42)).add(vec3(0.8, 0.9, 1).mul(lamp(-0.3))).mul(float(1.15).sub(rough));
  const ends = vec3(0.1, 0.32, 0.75).mul(smoothstep(0.25, 1, r.x.negate())).add(vec3(0.75, 0.27, 0.08).mul(smoothstep(0.25, 1, r.x)));
  const room = vec3(0.05, 0.065, 0.09).add(vec3(0.16, 0.19, 0.25).mul(smoothstep(-0.3, 1, r.y)));
  return room.add(lamps.mul(1.5)).add(ends.mul(0.55));
});
/** How strongly the reflections shine: lower at night. */
export const shine = uniform(1);

/** The static board. `solid`: walls, floor, crates, consoles, the hall; `water`: the flooded floor. */
export const boardMaterial = keyed((what: 'solid' | 'water') => {
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'board';
  const tint = attribute<'vec3'>('tint', 'vec3').xyz;
  const surf = attribute<'vec4'>('surf', 'vec4');
  const kind = surf.w;
  const isScreen = step(1.5, kind).mul(step(kind, 2.5));
  const isLamp = step(2.5, kind);

  const up = step(0.5, abs(normalGeometry.y));
  const side = step(0.5, abs(normalGeometry.x));
  const p = positionWorld;
  const flat = mix(mix(p.xy, p.zy, side), p.xz, up);
  const stains = texture(noise(), flat.mul(0.29));

  const wear = stains.r.mul(0.5).add(stains.g.mul(0.78)).add(0.36);
  const albedo = tint.mul(mix(wear, float(1), clamp(isScreen.add(isLamp), 0, 1)));
  m.colorNode = albedo;
  const rough = clamp(surf.x.add(stains.r.sub(0.5).mul(0.55)), 0.08, 1);
  m.roughnessNode = rough;
  m.metalnessNode = surf.y;

  // The surface's small bumps, along the two axes of the face.
  const wave = (scale: number, x: number, y: number) => texture(noise(), p.xz.mul(scale).add(vec2(time.mul(x), time.mul(y)))).zw;
  const slope = what === 'water' ? wave(0.35, 0.02, 0.013).add(wave(0.22, -0.016, 0.011)).sub(1).mul(0.42) : stains.zw.sub(0.5).mul(0.35);
  const onWall: Node<'vec3'> = mix(vec3(slope.x, slope.y, 0), vec3(0, slope.y, slope.x), side);
  const bump = onWall.mul(up.oneMinus()).add( vec3(slope.x, 0, slope.y).mul(up));
  const n = normalWorldGeometry.add(bump).normalize();
  m.normalNode = n.transformDirection(cameraViewMatrix);

  const lit = texture(lightTex(), boardUv(0.34));
  const tiles = texture(tileTex(), crisp(boardUv(0.3)));
  const seen = smoothstep(0.4, 0.6, tiles.r);
  const scan = sin(p.y.mul(90).sub(time.mul(5))).mul(0.25).add(0.8);
  const pulse = sin(time.mul(7)).mul(0.5).add(0.5);
  const glowColour = mix(tint, alarmColour.mul(pulse.mul(1.6).add(0.2)), alarm.mul(isLamp));
  const mirror = reflection(n, rough).mul(mix(vec3(0.045), albedo, surf.y)).mul(shine);
  m.emissiveNode = albedo.mul(lit.rgb).mul(lampPower)
    .add(mirror)
    .add(albedo.mul(flashLight()).mul(seen))
    .add(glowColour.mul(surf.z).mul(mix(float(1), scan, isScreen)));

  // Unseen: a cold plan of the vault with thin lines between tiles; seen: the vault as it is.
  m.outputNode = Fn(() => {
    const lightOut = output.rgb.mul(mix(float(0.55), float(1), lit.a));
    const grey = pow(luma(tint).mul(wear).mul(lit.a), 0.8).mul(normalWorldGeometry.y.mul(0.45).add(0.55));
    const cell = abs(fract(p.xz.add(origin)).sub(0.5));
    const line = smoothstep(0.475, 0.5, cell.x.max(cell.y)).mul(up).mul(0.05);
    const cold = vec3(0.32, 0.5, 0.8).mul(grey.mul(veil).add(line)).add(output.rgb.mul(0.05)).add(glowColour.mul(surf.z).mul(0.14));
    // The border of what is seen, as a line of light on the ground.
    const edge = smoothstep(0.3, 0.5, tiles.r).mul(float(1).sub(smoothstep(0.5, 0.68, tiles.r))).mul(up);
    // Where a seen enemy can strike next turn: slanted red stripes.
    const danger = smoothstep(0.4, 0.6, tiles.g).mul(up);
    const stripes = smoothstep(0.55, 0.75, abs(fract(p.x.add(p.z).mul(2.2)).sub(0.5)).mul(2));
    const rim = smoothstep(0.35, 0.5, tiles.g).mul(float(1).sub(smoothstep(0.5, 0.65, tiles.g))).mul(up);
    // The alarm: beams of the warning lamps sweep the whole vault, seen or not.
    const turn = atan(p.z, p.x).add(time.mul(2.4));
    const sweep = pow(abs(sin(turn)), 14).mul(p.xz.length().mul(0.12).clamp(0, 1)).mul(smoothstep(16, 7, p.xz.length())).mul(normalWorldGeometry.y.mul(0.5).add(0.5));
    const warning = alarmColour.mul(sweep.mul(0.2).add(pulse.mul(0.025))).mul(alarm);
    const out = mix(cold, lightOut, seen)
      .add(warning)
      .add(vec3(0.1, 0.42, 0.8).mul(edge).mul(0.7))
      .add(vec3(1, 0.06, 0.12).mul(danger.mul(stripes.mul(0.085).add(0.025)).add(rim.mul(0.4))));
    return vec4(out, 1);
  })();
  return m;
});

