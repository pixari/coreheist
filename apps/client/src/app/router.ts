/**
 * A small typed router over the History API (docs/architecture/client.md). Routes live in
 * `history.state`, not in the path, so the server needs no rewrites and an invite link
 * (`?match=…`) keeps its query. The phone's back button goes back one screen.
 */
import { signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';

export type LoadoutTab = 'squad' | 'deck';

export type Route =
  | { readonly name: 'home' }
  | { readonly name: 'loadout'; readonly tab: LoadoutTab }
  | { readonly name: 'setup' }
  | { readonly name: 'rules' }
  | { readonly name: 'lobby' }
  | { readonly name: 'match' }
  | { readonly name: 'result' }
  | { readonly name: 'about' }
  | { readonly name: 'feedback' }
  | { readonly name: 'account' }
  | { readonly name: 'history' };

export type RouteName = Route['name'];

const NAMES: readonly RouteName[] = ['home', 'loadout', 'setup', 'rules', 'lobby', 'match', 'result', 'about', 'feedback', 'account', 'history'];

/** The parts of `window.history` and `window` the router uses, so tests can pass fakes. */
export interface HistoryLike {
  pushState(state: unknown, unused: string): void;
  replaceState(state: unknown, unused: string): void;
  back(): void;
}
export interface PopSource {
  addEventListener(type: 'popstate', listener: (e: { state: unknown }) => void): void;
}

export function isRoute(x: unknown): x is Route {
  if (!x || typeof x !== 'object') return false;
  const r = x as { name?: unknown; tab?: unknown };
  if (!NAMES.includes(r.name as RouteName)) return false;
  return r.name !== 'loadout' || r.tab === 'squad' || r.tab === 'deck';
}

export interface Router {
  readonly route: ReadonlySignal<Route>;
  /** A new screen; back returns to the current one. */
  go(to: Route): void;
  /** Swaps the current screen without a history step (tabs, or moving on from a lobby). */
  replace(to: Route): void;
  back(): void;
  /**
   * Called before a back step leaves `from`. Returning false keeps the person on `from` (a match is
   * not left by an accidental swipe back).
   */
  guard: ((from: Route, to: Route) => boolean) | null;
}

/**
 * The app always opens on `initial`: after a reload there is no screen state to go back to (no
 * match, no lobby), so an old route in the history is not trusted.
 */
export function createRouter(history: HistoryLike, pop: PopSource, initial: Route = { name: 'home' }): Router {
  const route = signal<Route>(initial);
  history.replaceState(initial, '');
  const router: Router = {
    route,
    guard: null,
    go(to) {
      history.pushState(to, '');
      route.value = to;
    },
    replace(to) {
      history.replaceState(to, '');
      route.value = to;
    },
    back() {
      history.back();
    },
  };
  pop.addEventListener('popstate', (e) => {
    const to = isRoute(e.state) ? e.state : initial;
    const from = route.value;
    if (router.guard && !router.guard(from, to)) {
      history.pushState(from, '');
      return;
    }
    route.value = to;
  });
  return router;
}
