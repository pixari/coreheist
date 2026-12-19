import { describe, expect, it } from 'vitest';
import { match, ok } from './helpers.ts';

describe('concede', () => {
  it('Either side may give up at any moment; the other wins by forfeit', () => {
    const s = match();
    const waiting = s.turn.side === 0 ? 1 : 0;
    const t = ok(s, waiting, { type: 'concede' });
    expect(t.result).toEqual({ winner: s.turn.side, reason: 'forfeit', turn: t.turnNumber[t.turn.side] });
  });
});
