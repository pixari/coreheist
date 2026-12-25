/** The signed-in player's past matches, read a page at a time while the history screen is open. */
import { signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { HistoryApi } from '../match/history.ts';
import type { HistoryState } from '../screens/history/HistoryScreen.tsx';

const EMPTY: HistoryState = { matches: [], more: false, status: 'loading' };

export interface MatchHistory {
  readonly state: ReadonlySignal<HistoryState>;
  /** Starts again from the newest match. */
  open(): Promise<void>;
  /** The next page, or the same one again after a failure. */
  more(): Promise<void>;
}

export function createHistory(api: HistoryApi, signedOut: () => void): MatchHistory {
  const state = signal<HistoryState>(EMPTY);
  let next: string | null = null;
  // An answer to an earlier opening (perhaps another account's) is dropped.
  let opening = 0;

  const load = async (): Promise<void> => {
    const mine = opening;
    state.value = { ...state.value, status: 'loading' };
    const page = await api(next);
    if (mine !== opening) return;
    if (!page.ok) {
      state.value = { ...state.value, status: 'failed' };
      if (page.error === 'signed_out') signedOut();
      return;
    }
    next = page.next;
    state.value = { matches: [...state.value.matches, ...page.matches], more: next !== null, status: 'ready' };
  };
  return {
    state,
    open() {
      opening += 1;
      next = null;
      state.value = EMPTY;
      return load();
    },
    async more() {
      if (state.value.status !== 'loading') await load();
    },
  };
}
