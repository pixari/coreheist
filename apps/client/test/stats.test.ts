import { describe, expect, it } from 'vitest';
import type { GameEvent, MatchView } from '@coreheist/rules';
import { Session } from '../src/match/session.ts';
import { matchStats } from '../src/match/stats.ts';

const CONFIG = {
  seed: 7,
  map: 'alpha' as const,
  human: { squad: ['runner', 'scout', 'guard'] as const, deck: ['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit'] as const },
  bot: { squad: ['runner', 'runner', 'guard'] as const, deck: ['scan', 'scan', 'smoke', 'smoke', 'decoy', 'decoy', 'assault', 'assault'] as const },
};

describe('match stats', () => {
  it('counts what the person did and what happened to them', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const v = new Session(CONFIG as any).view();
    const mine = v.units[0]!.id;
    const p = { x: 0, y: 0 };
    const events = [
      { type: 'moved', unit: mine, path: [p, p, p] },
      { type: 'moved', unit: 'enemy-1', path: [p] },
      { type: 'attacked', unit: mine, target: 'enemy-1', damage: 2, surprise: true },
      { type: 'attacked', unit: 'enemy-1', target: mine, damage: 1, surprise: false },
      { type: 'mineTriggered', unit: mine, at: p, damage: 1 },
      { type: 'downed', unit: 'enemy-1', at: p },
      { type: 'downed', unit: mine, at: p },
      { type: 'cardPlayed', side: v.side, card: 'aim' },
      { type: 'cardPlayed', side: 1 - v.side, card: 'scan' },
    ] as unknown as GameEvent[];
    expect(matchStats({ ...v, events } as MatchView)).toEqual({ dealt: 2, taken: 2, downs: 1, lost: 1, cards: 1, tiles: 3 });
  });
});
