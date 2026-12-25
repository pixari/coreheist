import type { ClassId, EndReason } from '@coreheist/rules';

/** One finished match, as its player knew it when it ended (`GET /api/account/matches`). */
export interface PastMatch {
  readonly id: string;
  readonly mode: 'online' | 'bot';
  readonly endedAt: number;
  readonly map: string;
  readonly night: boolean;
  readonly outcome: 'win' | 'loss' | 'draw';
  readonly reason: EndReason;
  readonly turn: number;
  readonly squad: readonly ClassId[];
  /** How the rating moved and where it got; null when the match was not rated. */
  readonly rated: { readonly change: number; readonly rating: number } | null;
  readonly opponent: { readonly kind: 'player' | 'guest' | 'bot' | 'deleted'; readonly name: string | null };
}

export type HistoryPage =
  | { readonly ok: true; readonly matches: readonly PastMatch[]; readonly next: string | null }
  | { readonly ok: false; readonly error: string };

/** Asks for a page of the signed-in player's matches, newest first; `before` is the last page's `next`. */
export type HistoryApi = (before: string | null) => Promise<HistoryPage>;

export function historyApi(fetch: (url: string) => Promise<Response>): HistoryApi {
  return async (before) => {
    let res: Response;
    try {
      res = await fetch(`/api/account/matches${before === null ? '' : `?before=${encodeURIComponent(before)}`}`);
    } catch {
      return { ok: false, error: 'offline' };
    }
    const data = (await res.json().catch(() => null)) as { matches?: PastMatch[]; next?: string | null; error?: string } | null;
    if (res.ok && data?.matches) return { ok: true, matches: data.matches, next: data.next ?? null };
    return { ok: false, error: data?.error ?? 'unavailable' };
  };
}
