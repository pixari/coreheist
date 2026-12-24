/**
 * Keeps the board smooth on slow devices: it watches how long frames take and steps the drawing
 * quality down. Pure. It never steps back up, so the picture does not flicker between two levels.
 */
export interface Level {
  /** The most device pixels drawn per CSS pixel. */
  readonly pixels: number;
  /** The glow pass. */
  readonly glow: boolean;
}
export const LEVELS: readonly Level[] = [
  { pixels: 2, glow: true },
  { pixels: 1.5, glow: true },
  { pixels: 1.25, glow: false },
  { pixels: 0.9, glow: false },
];

/** Frames measured before deciding, and the slowest average that is still fine (45 frames a second). */
const WINDOW = 40;
/** A very slow device is not made to wait for all of them. */
const WINDOW_MS = 1500;
const SLOW_MS = 22;
/** Longer gaps are the page being hidden or a map being built, not slow drawing. */
const GAP_MS = 1500;

export class Quality {
  #level = 0;
  #sum = 0;
  #count = 0;
  /** The first frames after a new map compile materials: they do not count. */
  #skip = 5;

  get level(): Level {
    return LEVELS[this.#level] as Level;
  }

  /** The time the last drawn frame took. Returns true when the level has changed. */
  frame(ms: number): boolean {
    if (ms > GAP_MS) return false;
    if (this.#skip > 0) { this.#skip--; return false; }
    this.#sum += ms;
    if (++this.#count < WINDOW && (this.#sum < WINDOW_MS || this.#count < 4)) return false;
    const mean = this.#sum / this.#count;
    const slow = mean > SLOW_MS;
    this.#sum = this.#count = 0;
    if (!slow || this.#level >= LEVELS.length - 1) return false;
    // Far too slow: straight to the lowest level.
    this.#level = mean > SLOW_MS * 3 ? LEVELS.length - 1 : this.#level + 1;
    this.#skip = 3;
    return true;
  }

  settle(): void {
    this.#skip = 5;
    this.#sum = this.#count = 0;
  }
}
