/** sfc32: a small, fast, seedable PRNG. Its state lives in the match state. */

export type RngState = [number, number, number, number];

export function seedRng(seed: number): RngState {
  const s: RngState = [0x9e3779b9, 0x243f6a88, 0xb7e15162, seed >>> 0];
  for (let i = 0; i < 12; i++) next(s);
  return s;
}

/** Advances the state in place; returns a float in [0, 1). */
export function next(s: RngState): number {
  const [a, b, c, d] = s;
  const t = (((a + b) >>> 0) + d) >>> 0;
  s[3] = (d + 1) >>> 0;
  s[0] = (b ^ (b >>> 9)) >>> 0;
  s[1] = (c + (c << 3)) >>> 0;
  const r = ((c << 21) | (c >>> 11)) >>> 0;
  s[2] = (r + t) >>> 0;
  return t / 4294967296;
}

export function int(s: RngState, n: number): number {
  return Math.floor(next(s) * n);
}

export function shuffle<T>(s: RngState, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = int(s, i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

export function id(s: RngState): string {
  return 'e' + int(s, 0x7fffffff).toString(36).padStart(6, '0');
}
