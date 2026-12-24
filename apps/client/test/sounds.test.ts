import { describe, expect, it } from 'vitest';
import type { GameEvent, MatchView } from '@coreheist/rules';
import { Session } from '../src/match/session.ts';
import { cuesFor, intensityOf } from '../src/match/sounds.ts';

const CONFIG = {
  seed: 7,
  map: 'alpha' as const,
  human: { squad: ['runner', 'scout', 'guard'] as const, deck: ['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit'] as const },
  bot: { squad: ['runner', 'runner', 'guard'] as const, deck: ['scan', 'scan', 'smoke', 'smoke', 'decoy', 'decoy', 'assault', 'assault'] as const },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const view = (): MatchView => new Session(CONFIG as any).view();
const ev = (e: unknown): GameEvent => e as GameEvent;
const sounds = (v: MatchView, events: unknown[]): string[] => cuesFor(v, events.map(ev)).map((c) => c.sound);

describe('match sounds', () => {
  it('steps once per tile walked, at most six, and later sounds wait for the steps', () => {
    const v = view();
    const p = { x: 0, y: 0 };
    const cues = cuesFor(v, [ev({ type: 'moved', unit: v.units[0]!.id, path: [p, p, p] }), ev({ type: 'cardPlayed', card: 'aim' })]);
    expect(cues.map((c) => c.sound)).toEqual(['step', 'step', 'step', 'card']);
    expect(cues[3]!.delay).toBeGreaterThan(cues[2]!.delay);
    expect(sounds(v, [{ type: 'moved', unit: 'x', path: Array(12).fill(p) }])).toHaveLength(6);
  });

  it('tells a hard hit from a plain one, and our core taken from theirs', () => {
    const v = view();
    const enemy = 1 - v.side;
    expect(sounds(v, [
      { type: 'attacked', damage: 1, surprise: false },
      { type: 'attacked', damage: 1, surprise: true },
      { type: 'coreTaken', owner: v.side },
      { type: 'coreTaken', owner: enemy },
    ])).toEqual(['hit', 'critical', 'alarm', 'pickup']);
  });

  it('marks the start of each turn and the end of the match from this side', () => {
    const v = view();
    const enemy = 1 - v.side;
    expect(sounds(v, [
      { type: 'turnStarted', side: v.side, turn: 2 },
      { type: 'turnStarted', side: enemy, turn: 2 },
      { type: 'matchEnded', result: { winner: v.side } },
      { type: 'matchEnded', result: { winner: enemy } },
      { type: 'matchEnded', result: { winner: null } },
    ])).toEqual(['turn', 'enemyTurn', 'win', 'lose', 'draw']);
  });

  it('is quiet for events with no sound', () => {
    expect(sounds(view(), [{ type: 'decoyVanished' }, { type: 'marked', unit: 'not-ours' }])).toEqual([]);
  });

  it('starts calm and rises when a core leaves its pedestal', () => {
    const v = view();
    expect(intensityOf(v)).toBe(0);
    const taken = { ...v, cores: v.cores.map((c, i) => (i === 0 ? { ...c, at: 'carried' } : c)) } as unknown as MatchView;
    expect(intensityOf(taken)).toBe(2);
    expect(intensityOf({ ...taken, result: { winner: null } } as unknown as MatchView)).toBe(0);
  });
});
