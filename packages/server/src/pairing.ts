/** Who meets whom, pure (openspec: matchmaking). */

export interface Searcher {
  readonly id: string;
  /** The account, so that nobody meets themselves; null for a guest. */
  readonly account: number | null;
  readonly rating: number;
  /** When the search began, in ms. */
  readonly since: number;
}

/** The rating difference a player accepts at once, and how much more for each second waited. */
export const FIRST_GAP = 100;
export const GAP_PER_SECOND = 30;
/** After this long anyone will do. */
export const ANYONE_AFTER_MS = 30_000;

function accepts(s: Searcher, now: number): number {
  const waited = now - s.since;
  return waited >= ANYONE_AFTER_MS ? Infinity : FIRST_GAP + (waited / 1000) * GAP_PER_SECOND;
}

/** The pairs to make now. The one waiting longest goes first and gets the closest rating both accept. */
export function pair<S extends Searcher>(searching: readonly S[], now: number): [S, S][] {
  const left = [...searching].sort((a, b) => a.since - b.since);
  const pairs: [S, S][] = [];
  for (let first = left.shift(); first; first = left.shift()) {
    let best = -1;
    let gap = Infinity;
    for (const [i, other] of left.entries()) {
      if (first.account !== null && first.account === other.account) continue;
      const d = Math.abs(first.rating - other.rating);
      if (d > accepts(first, now) || d > accepts(other, now) || (best >= 0 && d >= gap)) continue;
      best = i;
      gap = d;
    }
    const [other] = best >= 0 ? left.splice(best, 1) : [];
    if (other) pairs.push([first, other]);
  }
  return pairs;
}
