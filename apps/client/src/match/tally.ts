type Mode = 'bot' | 'online';
type Track = (event: 'match-started' | 'match-finished', data: { readonly mode: Mode }) => void;

/** Remembers, across a reload of the page, that the match in progress was already counted as started. */
export interface TallyMemory {
  get(): boolean;
  set(started: boolean): void;
}

/** Counts each match once when the person first moves and once when it ends, and says only how it was played. */
export class Tally {
  readonly #track: Track;
  readonly #memory: TallyMemory;
  #started = false;
  #finished = false;

  constructor(track: Track, memory: TallyMemory) {
    this.#track = track;
    this.#memory = memory;
  }

  /** Another match begins. */
  next(): void {
    this.#memory.set(false);
    this.#started = false;
    this.#finished = false;
  }

  /** The match under way before a reload goes on. */
  resume(): void {
    this.#started = this.#memory.get();
    this.#finished = false;
  }

  moved(mode: Mode): void {
    if (this.#started) return;
    this.#started = true;
    this.#memory.set(true);
    this.#track('match-started', { mode });
  }

  /** A match the person never moved in is not one they played. */
  ended(mode: Mode): void {
    if (!this.#started || this.#finished) return;
    this.#finished = true;
    this.#track('match-finished', { mode });
  }
}
