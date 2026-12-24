/**
 * How a figure stands and moves, as pure functions of time: no animation files, tested in Node. A
 * pose is a turn (x, y, z in radians) for each bone, and where the hips and the whole figure are.
 *
 * Figures face +z, their left is +x. A positive turn around x leans the spine forward, and swings a
 * hanging arm or leg backwards.
 */
export const BONES = ['root', 'hips', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR', 'gear'] as const;
export type Bone = (typeof BONES)[number];
type Turn = readonly [number, number, number];

export interface Pose {
  readonly turns: Readonly<Partial<Record<Bone, Turn>>>;
  /** The hips' height change; the figure's push forward; its height above the ground. */
  readonly sink: number;
  readonly push: number;
  readonly lift: number;
}

/** What a figure does once, from 0 to 1. */
export type Action = 'strike' | 'shove' | 'cast' | 'stagger' | 'fall' | 'rise' | 'dragged' | 'cheer';

/** How long each action takes, in ms. */
export const ACTION_MS: Readonly<Record<Action, number>> = { strike: 420, shove: 420, cast: 560, stagger: 380, fall: 620, rise: 620, dragged: 260, cheer: 900 };
/** When, in a strike or a shove, the blow lands. */
export const IMPACT = 0.42;

const { sin, cos, PI, min, max, abs } = Math;
const ease = (k: number): number => k * k * (3 - 2 * k);
const span = (k: number, a: number, b: number): number => ease(max(0, min(1, (k - a) / (b - a))));
/** Goes up to 1 at `peak` and back to 0 at the end. */
const wave = (k: number, peak: number): number => (k < peak ? span(k, 0, peak) : 1 - span(k, peak, 1));

/** Waiting: breathing and looking around. `seed` keeps figures from moving together. */
export function idle(t: number, seed: number): Pose {
  const s = t / 1000 + seed * 7;
  const breath = sin(s * 2.1);
  const look = sin(s * 0.55) * sin(s * 0.23 + seed);
  return {
    turns: {
      hips: [0, look * 0.08, 0],
      chest: [0.1 + breath * 0.025, look * 0.14, sin(s * 0.8) * 0.02],
      head: [-0.05 - breath * 0.02, look * 0.5, 0],
      armL: [-0.3 + breath * 0.03, 0, 0.16],
      foreL: [-0.75, 0, 0],
      armR: [-0.12 - breath * 0.03, 0, -0.18],
      foreR: [-0.6, 0, 0],
      legL: [-0.2, 0, 0.08],
      shinL: [0.24, 0, 0],
      legR: [0.12, 0, -0.1],
      shinR: [0.2, 0, 0],
      gear: [breath * 0.04, look * 0.3, 0],
    },
    sink: -0.018 + breath * 0.006,
    push: 0,
    lift: 0,
  };
}

/** Running: `phase` is in steps (one per half cycle). */
export function run(phase: number): Pose {
  const a = phase * PI;
  const s = sin(a);
  const c = cos(a);
  return {
    turns: {
      hips: [0.12, s * 0.18, 0],
      chest: [0.32, -s * 0.3, 0],
      head: [-0.28, s * 0.12, 0],
      armL: [s * 0.95, 0, 0.12],
      foreL: [-1.35 + s * 0.25, 0, 0],
      armR: [-s * 0.95, 0, -0.12],
      foreR: [-1.35 - s * 0.25, 0, 0],
      legL: [-0.15 - s * 0.95, 0, 0],
      shinL: [0.35 + max(0, c) * 1.25, 0, 0],
      legR: [-0.15 + s * 0.95, 0, 0],
      shinR: [0.35 + max(0, -c) * 1.25, 0, 0],
      gear: [0.5 + s * 0.12, 0, s * 0.1],
    },
    sink: -0.05 + abs(c) * 0.045,
    push: 0,
    lift: 0,
  };
}

/** Through the air, up onto a crate, down from it, or in a leap: `k` from 0 to 1. */
export function vault(k: number): Pose {
  const tuck = sin(k * PI);
  return {
    turns: {
      hips: [0.25 * tuck, 0, 0],
      chest: [0.25 + 0.25 * tuck, 0, 0],
      head: [-0.3 * tuck, 0, 0],
      armL: [-1.9 * tuck, 0, 0.5 * tuck],
      foreL: [-0.6, 0, 0],
      armR: [-1.5 * tuck, 0, -0.5 * tuck],
      foreR: [-0.6, 0, 0],
      legL: [-1.5 * tuck, 0, 0],
      shinL: [0.2 + 1.5 * tuck, 0, 0],
      legR: [-0.7 * tuck, 0, 0],
      shinR: [0.2 + 1.3 * tuck, 0, 0],
      gear: [0.8 * tuck, 0, 0],
    },
    sink: -0.03,
    push: 0,
    lift: 0,
  };
}

function strike(k: number): Pose {
  const wind = span(k, 0, 0.26) * (1 - span(k, 0.28, IMPACT));
  const hit = span(k, 0.28, IMPACT) * (1 - span(k, 0.6, 1));
  return {
    turns: {
      hips: [0.05 + hit * 0.18, wind * -0.6 + hit * 0.65, 0],
      chest: [0.1 + hit * 0.32, wind * -0.55 + hit * 0.7, 0],
      head: [-0.15 * hit, (wind - hit) * 0.7, 0],
      armR: [-0.12 + wind * 0.95 - hit * 1.5, 0, -0.18 - wind * 0.35],
      foreR: [-0.6 - wind * 1.3 + hit * 0.5, 0, 0],
      armL: [-0.3 - wind * 0.9 + hit * 0.8, 0, 0.16],
      foreL: [-0.75 - hit * 0.8, 0, 0],
      legL: [-0.2 - hit * 0.65, 0, 0],
      shinL: [0.24 + hit * 0.5, 0, 0],
      legR: [0.12 + hit * 0.6, 0, 0],
      shinR: [0.2 + wind * 0.3, 0, 0],
      gear: [hit * 0.5 - wind * 0.3, 0, 0],
    },
    sink: -0.03 - hit * 0.07 - wind * 0.03,
    push: hit * 0.36 - wind * 0.09,
    lift: 0,
  };
}

function shove(k: number): Pose {
  const wind = span(k, 0, 0.26) * (1 - span(k, 0.28, IMPACT));
  const hit = span(k, 0.28, IMPACT) * (1 - span(k, 0.65, 1));
  return {
    turns: {
      chest: [0.1 - wind * 0.2 + hit * 0.5, 0, 0], hips: [hit * 0.2, 0, 0], head: [-hit * 0.4, 0, 0],
      armL: [-0.3 + wind * 0.4 - hit * 1.2, 0, 0.1], foreL: [-0.75 - wind * 0.9 + hit * 0.7, 0, 0],
      armR: [-0.12 + wind * 0.4 - hit * 1.4, 0, -0.1], foreR: [-0.6 - wind * 0.9 + hit * 0.55, 0, 0],
      legL: [-0.2 - hit * 0.6, 0, 0], shinL: [0.24 + hit * 0.45, 0, 0], legR: [0.12 + hit * 0.6, 0, 0], shinR: [0.2, 0, 0],
    },
    sink: -0.03 - hit * 0.06, push: hit * 0.32 - wind * 0.08, lift: 0,
  };
}

function cast(k: number): Pose {
  const up = wave(k, 0.35);
  return {
    turns: {
      chest: [0.1 - up * 0.22, up * 0.25, 0], head: [-up * 0.3, 0, 0],
      armR: [-0.12 - up * 2.5, 0, -0.18 - up * 0.2], foreR: [-0.6 + up * 0.5, 0, 0],
      armL: [-0.3 + up * 0.3, 0, 0.16 + up * 0.35], foreL: [-0.75, 0, 0],
      legL: [-0.2, 0, 0.08], shinL: [0.24, 0, 0], legR: [0.12, 0, -0.1], shinR: [0.2, 0, 0],
      gear: [0, up * 2, 0],
    },
    sink: -0.018, push: 0, lift: up * 0.03,
  };
}

function stagger(k: number): Pose {
  const hit = wave(k, 0.2);
  return {
    turns: {
      hips: [-0.15 * hit, 0.2 * hit, 0], chest: [0.1 - hit * 0.75, hit * 0.35, hit * 0.15], head: [-hit * 0.45, 0, hit * 0.25],
      armL: [-0.3 - hit * 0.9, 0, 0.16 + hit * 0.8], foreL: [-0.75, 0, 0], armR: [-0.12 - hit * 0.6, 0, -0.18 - hit * 0.9], foreR: [-0.6, 0, 0],
      legL: [-0.2 + hit * 0.2, 0, 0.08], shinL: [0.24 + hit * 0.3, 0, 0], legR: [0.12 + hit * 0.5, 0, -0.1], shinR: [0.2 + hit * 0.2, 0, 0],
      gear: [-hit * 0.5, 0, 0],
    },
    sink: -0.02 - hit * 0.04, push: -hit * 0.2, lift: 0,
  };
}

function fall(k: number): Pose {
  const back = span(k, 0, 0.62);
  const limp = span(k, 0.1, 0.5);
  return {
    turns: {
      root: [-back * 1.45, 0, 0], chest: [-0.3 * limp, 0.2 * limp, 0], head: [-0.4 * limp, 0.3 * limp, 0],
      armL: [-1.6 * limp, 0, 0.16 + limp * 0.9], foreL: [-0.4, 0, 0], armR: [-1.2 * limp, 0, -0.18 - limp * 1.1], foreR: [-0.5, 0, 0],
      legL: [-0.7 * limp, 0, 0.15], shinL: [0.24 + limp * 0.8, 0, 0], legR: [-0.15 * limp, 0, -0.15], shinR: [0.2 + limp * 0.3, 0, 0],
      gear: [-limp * 0.8, 0, 0],
    },
    sink: 0, push: -0.32 * back, lift: sin(min(1, k / 0.62) * PI) * 0.16 + back * 0.1,
  };
}

function rise(k: number): Pose {
  const down = 1 - span(k, 0.25, 0.9);
  return {
    turns: {
      hips: [0.3 * down, 0, 0], chest: [0.1 + 0.6 * down, 0, 0], head: [0.4 * down, 0, 0],
      armL: [-0.3 - 0.5 * down, 0, 0.16], foreL: [-0.75, 0, 0], armR: [-0.12 - 0.9 * down, 0, -0.18], foreR: [-0.6 + 0.4 * down, 0, 0],
      legL: [-0.2 - 1.3 * down, 0, 0.08], shinL: [0.24 + 1.3 * down, 0, 0], legR: [0.12 + 0.1 * down, 0, -0.1], shinR: [0.2 + 1.4 * down, 0, 0],
    },
    sink: -0.02 - 0.2 * down, push: 0, lift: 0,
  };
}

function cheer(k: number): Pose {
  const up = wave(k, 0.3);
  const beat = abs(sin(k * PI * 3));
  return {
    turns: {
      chest: [-0.15 * up, 0, 0], head: [-0.35 * up, 0, 0], armL: [-0.3 - up * 2.5, 0, 0.16 + 0.3 * up], foreL: [-0.75 + up * 0.5, 0, 0],
      armR: [-0.12 - up * 2.7, 0, -0.18 - 0.3 * up], foreR: [-0.6 + up * 0.4, 0, 0], legL: [-0.1, 0, 0.1], shinL: [0.15, 0, 0], legR: [0.05, 0, -0.1], shinR: [0.15, 0, 0],
    },
    sink: 0, push: 0, lift: beat * up * 0.14,
  };
}

export function act(action: Action, k: number): Pose {
  switch (action) {
    case 'strike': return strike(k);
    case 'shove': return shove(k);
    case 'cast': return cast(k);
    case 'stagger':
    case 'dragged': return stagger(k);
    case 'fall': return fall(k);
    case 'rise': return rise(k);
    case 'cheer': return cheer(k);
  }
}
