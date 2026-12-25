import type { Rating } from './rating.ts';
import type { ClassId, EndReason, Modifier, Side } from '@coreheist/rules';

/** The account a seat belongs to. It stays on the server: the other seat only gets the name. */
export interface SeatAccount {
  readonly key: number;
  readonly name: string;
  readonly rating: Rating;
}

/** Whether a match will move the ratings: `limit` when these two have played enough today, `no` with a guest. */
export type Counts = 'yes' | 'limit' | 'no';

/** How a rated match moved a seat's rating. */
export interface RatingMove {
  readonly change: number;
  readonly rating: Rating;
}

/** Who sat on one side of a finished match. */
export interface PlayedSeat {
  readonly kind: 'account' | 'guest' | 'bot';
  /** The account's key, for `account`. */
  readonly account: number | null;
  /** A guest's call sign, if it had one. An account's name is read from the account. */
  readonly name: string | null;
  readonly squad: readonly ClassId[];
}

export interface PlayedMatch {
  /** The same as the recording's. */
  readonly id: string;
  readonly mode: 'online' | 'bot';
  readonly build: string;
  readonly endedAt: number;
  readonly map: string;
  readonly modifier: Modifier;
  readonly winner: Side | null;
  readonly reason: EndReason;
  readonly turn: number;
  readonly seats: readonly [PlayedSeat, PlayedSeat];
}

/** What the match server needs from the accounts: who takes a seat, and where a finished match goes. */
export interface MatchAccounts {
  /** The account signed in on the browser these headers come from; null for a guest or another site's page. */
  seatedBy(headers: SeatHeaders): SeatAccount | null;
  /** Keeps the match and moves the ratings; null when it was not rated. */
  played(match: PlayedMatch): readonly [RatingMove, RatingMove] | null;
  /** Whether a match between these two, finished now, would be rated. */
  counts(a: SeatAccount | null, b: SeatAccount | null): Counts;
}

export interface SeatHeaders {
  readonly origin: string | null | undefined;
  readonly host: string | null | undefined;
  readonly cookie: string | null | undefined;
}

/**
 * A match as its player finds it in the history: what they knew when it ended. The opponent's squad
 * and deck are not here, because the fog may have hidden them.
 */
export interface HistoryEntry {
  readonly id: string;
  readonly mode: 'online' | 'bot';
  readonly endedAt: number;
  readonly map: string;
  readonly night: boolean;
  readonly outcome: 'win' | 'loss' | 'draw';
  readonly reason: EndReason;
  readonly turn: number;
  readonly squad: readonly ClassId[];
  /** How the player's rating moved and where it got; null when the match was not rated. */
  readonly rated: { readonly change: number; readonly rating: number } | null;
  /** `deleted`: a player whose account is gone. */
  readonly opponent: { readonly kind: 'player' | 'guest' | 'bot' | 'deleted'; readonly name: string | null };
}

/** Whether a request comes from a page of the host it is sent to. Browsers always say; others may not. */
export function sameOrigin(origin: string | null | undefined, host: string | null | undefined): boolean {
  return !!origin && !!host && URL.canParse(origin) && new URL(origin).host === host;
}
