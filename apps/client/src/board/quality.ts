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
const SLOW_MS = 22;
/** Longer gaps are the page being hidden or a map being built, not slow drawing. */
const GAP_MS = 400;

export class Quality {
  #level = 0;
  #sum = 0;
  #count = 0;
  /** The first frames after a new map compile materials: they do not count. */
  #skip = 12;

  get level(): Level {
    return LEVELS[this.#level] as Level;
  }

  /** The time the last drawn frame took. Returns true when the level has changed. */
  frame(ms: number): boolean {
    if (ms > GAP_MS) return false;
    if (this.#skip > 0) { this.#skip--; return false; }
    this.#sum += ms;
    if (++this.#count < WINDOW) return false;
    const slow = this.#sum / this.#count > SLOW_MS;
    this.#sum = this.#count = 0;
    if (!slow || this.#level >= LEVELS.length - 1) return false;
    this.#level++;
    this.#skip = 6;
    return true;
  }

  settle(): void {
    this.#skip = 12;
    this.#sum = this.#count = 0;
  }
}
