/** Ratings as the server tells them, and in words (openspec: rating). */

export interface Rating {
  readonly value: number;
  /** Rated matches finished. */
  readonly matches: number;
}

/** Whether a match moves the ratings: `limit` when these two have played enough today, `no` with a guest. */
export type Counts = 'yes' | 'limit' | 'no';

/** How a match moved this player's rating. */
export interface RatingMove {
  readonly change: number;
  readonly rating: Rating;
}

/** Matches until a rating is settled; the server uses the same number. */
export const SETTLED_AFTER = 20;

/** "1064", or "1064?" while it is uncertain. */
export function ratingText({ value, matches }: Rating): string {
  return `${value}${matches < SETTLED_AFTER ? '?' : ''}`;
}

/** "+18", "−7", "±0". */
export function changeText(change: number): string {
  return change === 0 ? '±0' : change > 0 ? `+${change}` : `−${-change}`;
}

/** What both players read before the start; nothing when one of them has no rating. */
export function countsText(counts: Counts): string | null {
  if (counts === 'yes') return 'Rated match';
  return counts === 'limit' ? 'Not rated: three rated matches a day against the same player' : null;
}
