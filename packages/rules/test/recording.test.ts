import { describe, expect, it } from 'vitest';
import { apply, Recorder, replayRecording } from '../src/index.ts';
import type { Intent } from '../src/index.ts';
import { match } from './helpers.ts';

describe('recordings', () => {
  it('Replay the moves to the same state, and refuse a recording that does not add up', () => {
    let s = match({ seed: 9, map: 'alpha' });
    const rec = new Recorder(s.config);
    for (let i = 0; i < 6; i++) {
      const side = s.turn.side;
      const intent: Intent = s.turn.mustDiscard > 0 ? { type: 'discard', card: s.hands[side][0] ?? 'sprint' } : { type: 'endTurn' };
      const r = apply(s, side, intent);
      if (!r.ok) throw new Error(r.error);
      s = r.state;
      rec.push(side, intent);
    }
    const replayed = replayRecording(rec.recording(null));
    expect(replayed.turnNumber).toEqual(s.turnNumber);
    expect(replayed.hands).toEqual(s.hands);
    expect(() => replayRecording({ ...rec.recording(null), result: { winner: 0, reason: 'capture', turn: 3 } })).toThrow();
    const wrongSide = rec.recording(null).moves.map(([side, i]) => [side === 0 ? 1 : 0, i] as const);
    expect(() => replayRecording({ ...rec.recording(null), moves: wrongSide })).toThrow();
  });
});
