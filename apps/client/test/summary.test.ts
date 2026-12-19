import { describe, expect, it } from 'vitest';
import { Session } from '../src/match/session.ts';
import { Names, summarizeOpponentTurn } from '../src/match/text.ts';

const CONFIG = {
  seed: 7,
  map: 'alpha' as const,
  human: { squad: ['runner', 'scout', 'guard'] as const, deck: ['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit'] as const },
  bot: { squad: ['runner', 'runner', 'guard'] as const, deck: ['scan', 'scan', 'smoke', 'smoke', 'decoy', 'decoy', 'assault', 'assault'] as const },
};

describe('turn summary', () => {
  it('is null until the bot has played, then names its turn or stays null if nothing was seen', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = new Session(CONFIG as any);
    const names = new Names();
    if (s.isHumanTurn()) {
      names.learn(s.view());
      expect(summarizeOpponentTurn(s.view(), names)).toBeNull();
      s.submit({ type: 'endTurn' });
    }
    for (let i = 0; i < 500 && !s.isHumanTurn() && !s.result; i++) s.botStep();
    const v = s.view();
    names.learn(v);
    const sum = summarizeOpponentTurn(v, names);
    if (sum) {
      expect(sum.title).toMatch(/^Bot's turn \d+$/);
      expect(sum.lines.length).toBeGreaterThan(0);
    }
  });

  it('reports what the person saw over a whole match', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = new Session(CONFIG as any);
    const names = new Names();
    let notable = 0;
    for (let t = 0; t < 40 && !s.result; t++) {
      for (let i = 0; i < 500 && !s.isHumanTurn() && !s.result; i++) s.botStep();
      if (s.result) break;
      const v = s.view();
      names.learn(v);
      const sum = summarizeOpponentTurn(v, names);
      if (sum) {
        expect(sum.lines.length).toBeGreaterThan(0);
        expect(sum.lines.join(' ')).not.toMatch(/Nothing happened|saw no enemy/);
        for (const l of sum.lines) expect(l).not.toMatch(/undefined|NaN/);
        notable += sum.lines.filter((l) => /core was taken|played|hit /.test(l)).length;
      }
      const own = v.turn.own;
      if (own && own.mustDiscard > 0) s.submit({ type: 'discard', card: v.hand[0]! });
      s.submit({ type: 'endTurn' });
    }
    expect(notable).toBeGreaterThan(0);
  });
});
