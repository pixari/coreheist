import { describe, expect, it } from 'vitest';
import { createRouter, isRoute } from '../src/app/router.ts';
import type { Route } from '../src/app/router.ts';

/** A history with a stack and popstate, like the browser's. */
function fakeHistory() {
  const stack: unknown[] = [null];
  let at = 0;
  const listeners: ((e: { state: unknown }) => void)[] = [];
  return {
    stack: () => stack.slice(0, at + 1),
    history: {
      pushState(state: unknown) { stack.splice(at + 1, stack.length, state); at++; },
      replaceState(state: unknown) { stack[at] = state; },
      back() { if (at > 0) { at--; for (const l of listeners) l({ state: stack[at] }); } },
    },
    pop: { addEventListener: (_: 'popstate', l: (e: { state: unknown }) => void) => listeners.push(l) },
  };
}

describe('router', () => {
  it('opens on home, goes forward, and back with the browser', () => {
    const h = fakeHistory();
    const r = createRouter(h.history, h.pop);
    expect(r.route.value).toEqual({ name: 'home' });
    r.go({ name: 'loadout', tab: 'squad' });
    r.replace({ name: 'loadout', tab: 'deck' });
    expect(h.stack()).toEqual([{ name: 'home' }, { name: 'loadout', tab: 'deck' }]);
    r.back();
    expect(r.route.value).toEqual({ name: 'home' });
  });

  it('a guard keeps the person in a running match', () => {
    const h = fakeHistory();
    const r = createRouter(h.history, h.pop);
    r.go({ name: 'match' });
    let allow = false;
    r.guard = (from: Route) => from.name !== 'match' || allow;
    r.back();
    expect(r.route.value).toEqual({ name: 'match' });
    expect(h.stack().at(-1)).toEqual({ name: 'match' });
    allow = true;
    r.back();
    expect(r.route.value).toEqual({ name: 'home' });
  });

  it('accepts only known routes from the history', () => {
    expect(isRoute({ name: 'home' })).toBe(true);
    expect(isRoute({ name: 'loadout', tab: 'deck' })).toBe(true);
    expect(isRoute({ name: 'loadout', tab: 'shop' })).toBe(false);
    expect(isRoute({ name: 'admin' })).toBe(false);
    expect(isRoute(null)).toBe(false);
  });
});
