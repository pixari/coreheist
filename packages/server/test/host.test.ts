import { describe, expect, it } from 'vitest';
import { apply, createMatch, view } from '@coreheist/rules';
import type { Side } from '@coreheist/rules';
import { Random, randomDeck, randomSquad, strongBot } from '@coreheist/sim';
import { MatchHost } from '../src/host.ts';

const A = { squad: ['runner', 'scout', 'guard'], deck: ['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit'] } as const;

describe('MatchHost', () => {
  it('starts only when both seats have a valid setup', () => {
    const h = new MatchHost('alpha', 1);
    expect(h.setup(0, { squad: ['runner'], deck: [] })).toEqual({ ok: false, error: 'invalid_squad' });
    expect(h.setup(0, null as never)).toEqual({ ok: false, error: 'invalid_setup' });
    expect(h.setup(0, A)).toEqual({ ok: true });
    expect(h.started).toBe(false);
    expect(h.view(0)).toBeNull();
    expect(h.setup(1, A)).toEqual({ ok: true });
    expect(h.started).toBe(true);
    expect(h.setup(1, A)).toEqual({ ok: false, error: 'already_started' });
  });

  it('refuses intents out of turn and malformed ones', () => {
    const h = new MatchHost('alpha', 2);
    h.setup(0, A);
    h.setup(1, A);
    const waiting = (1 - (h.turn ?? 0)) as Side;
    expect(h.submit(waiting, { type: 'endTurn' })).toEqual({ ok: false, error: 'not_your_turn' });
    expect(h.submit(h.turn ?? 0, { type: 'move', unit: 'nope', to: null } as never).ok).toBe(false);
    expect(h.submit(h.turn ?? 0, 42 as never).ok).toBe(false);
  });

  it('gives each seat exactly view(state, side) through a whole match', () => {
    for (const seed of [3, 4, 5]) {
      const rng = new Random(seed);
      const setups = [{ squad: randomSquad(rng), deck: randomDeck(rng) }, { squad: randomSquad(rng), deck: randomDeck(rng) }] as const;
      const h = new MatchHost('bravo', seed);
      h.setup(0, setups[0]);
      h.setup(1, setups[1]);
      // A shadow copy of the state, driven by the same intents, to compare views with.
      let shadow = createMatch({ seed, map: 'bravo', squads: [setups[0].squad, setups[1].squad], decks: [setups[0].deck, setups[1].deck] });
      const bots = [strongBot(seed), strongBot(seed + 1)];
      for (let i = 0; i < 5000 && !h.result; i++) {
        const side = h.turn as Side;
        const v = h.view(side);
        expect(v).toEqual(view(shadow, side));
        expect(h.view((1 - side) as Side)).toEqual(view(shadow, (1 - side) as Side));
        const intent = bots[side]!.next(v!);
        const r = h.submit(side, intent);
        const s = apply(shadow, side, intent);
        expect(r.ok).toBe(s.ok);
        if (s.ok) shadow = s.state;
        else {
          bots[side]!.rejected(s.ok ? '' : s.error, intent);
          h.submit(side, { type: 'endTurn' });
          const e = apply(shadow, side, { type: 'endTurn' });
          if (e.ok) shadow = e.state;
        }
      }
      expect(h.result).not.toBeNull();
    }
  });
});
