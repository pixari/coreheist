import { describe, expect, it } from 'vitest';
import { Session } from '../src/match/session.ts';
import { coach } from '../src/match/coach.ts';
import { IDLE } from '../src/match/input.ts';
import { ENEMY_CORE_DOWN, Names, summarizeOpponentTurn } from '../src/match/text.ts';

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

  // The owner's note of 2026-12-24 (map gen-40): "I did not get when I lost the stolen core". The
  // Runner took the core, Swap carried it along, and on the bot's turn its Guardian shoved the Runner.
  it('says who made a carrier drop the core, and where the core is now', () => {
    const config = {
      seed: 439985984, map: 'gen-40', modifier: 'none' as const,
      human: { squad: ['guard', 'scout', 'runner'], deck: ['sprint', 'throw', 'quickReturn', 'decoy', 'silence', 'silence', 'hook', 'swap'] },
      bot: { squad: ['scout', 'guard', 'scout'], deck: ['decoy', 'scan', 'quickReturn', 'silence', 'quickReturn', 'aim', 'swap', 'assault'] },
    };
    const end = { type: 'endTurn' } as const;
    const intents = [
      { type: 'move', unit: 'evy5b19', to: { x: 4, y: 4 } }, { type: 'move', unit: 'eu0etxh', to: { x: 3, y: 5 } }, end,
      { type: 'discard', card: 'decoy' }, { type: 'move', unit: 'evy5b19', to: { x: 6, y: 5 } }, { type: 'move', unit: 'eu0etxh', to: { x: 4, y: 3 } },
      { type: 'move', unit: 'e3rwojr', to: { x: 4, y: 7 } }, end,
      { type: 'discard', card: 'throw' }, { type: 'attack', unit: 'evy5b19', target: 'e6ulcv0' }, { type: 'move', unit: 'e3rwojr', to: { x: 7, y: 8 } },
      { type: 'move', unit: 'eu0etxh', to: { x: 6, y: 4 } }, end,
      { type: 'discard', card: 'silence' }, { type: 'playCard', card: 'silence', unit: 'e3rwojr' }, { type: 'move', unit: 'e3rwojr', to: { x: 10, y: 7 } },
      { type: 'attack', unit: 'evy5b19', target: 'e6ulcv0' }, { type: 'move', unit: 'eu0etxh', to: { x: 7, y: 4 } },
      { type: 'attack', unit: 'eu0etxh', target: 'e6ulcv0' }, end,
      { type: 'attack', unit: 'evy5b19', target: 'ep005i3' }, { type: 'attack', unit: 'eu0etxh', target: 'ep005i3' },
      { type: 'move', unit: 'e3rwojr', to: { x: 10, y: 5 } }, { type: 'move', unit: 'e3rwojr', to: { x: 10, y: 3 } },
      { type: 'playCard', card: 'swap', unit: 'e3rwojr', with: 'eu0etxh' }, end,
    ];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = Session.replay(config as any, intents as any);
    const v = s.view();
    expect(v.turn.own).toBeTruthy();
    const names = new Names();
    names.learn(v);
    const sum = summarizeOpponentTurn(v, names);
    expect(sum?.lines).toContain('Enemy Guardian shoved your Runner back: it dropped the enemy core.');
    // The Scout went down on the same turn, without the core: that line must not claim a drop.
    expect(sum?.lines).toContain('Your Scout is down.');
    expect(sum?.lines.at(-1)).toBe(ENEMY_CORE_DOWN);
    expect(coach(v, IDLE, true, false).text).toBe(ENEMY_CORE_DOWN);
  });
});
