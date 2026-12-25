/** Elo, pure (openspec: rating). */

export const START_RATING = 1000;
/** Rated matches until an account's rating is taken as settled: until then it moves twice as much. */
export const SETTLED_AFTER = 20;
/** Rated matches between the same two accounts in 24 hours. More can be played, unrated. */
export const RATED_PER_PAIR = 3;

export interface Rating {
  readonly value: number;
  /** Rated matches finished. */
  readonly matches: number;
}

/** 1 for a win, 0.5 for a draw, 0 for a loss. */
export type Score = 0 | 0.5 | 1;

/** How much `own` moves after a match against `theirs`. */
export function ratingChange(own: Rating, theirs: Rating, score: Score): number {
  const expected = 1 / (1 + 10 ** ((theirs.value - own.value) / 400));
  const change = Math.round((own.matches < SETTLED_AFTER ? 40 : 20) * (score - expected));
  // Never minus zero.
  return change || 0;
}
