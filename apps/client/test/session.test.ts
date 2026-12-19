import { describe, expect, it } from 'vitest';
import { replayRecording } from '@coreheist/rules';
import { strongBot } from '@coreheist/sim';
import { Session } from '../src/match/session.ts';
import type { SessionConfig } from '../src/match/session.ts';

const CONFIG: SessionConfig = {
  seed: 42,
  map: 'alpha',
  human: { squad: ['runner', 'scout', 'guard'], deck: ['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit'] },
  bot: { squad: ['runner', 'runner', 'guard'], deck: ['scan', 'scan', 'smoke', 'smoke', 'decoy', 'decoy', 'assault', 'assault'] },
};

function untilHuman(s: Session): void {
  for (let i = 0; i < 500 && !s.isHumanTurn() && !s.result; i++) s.botStep();
}

describe('session', () => {
  it('exposes the person view and nothing else', () => {
    const s = new Session(CONFIG);
    const keys = Object.keys(s).concat(Object.getOwnPropertyNames(Object.getPrototypeOf(s)));
    expect(keys.sort()).toEqual(['botStep', 'config', 'constructor', 'human', 'intents', 'isHumanTurn', 'moves', 'recording', 'result', 'startedAt', 'submit', 'turns', 'view'].sort());
    expect(s.view().side).toBe(0);
    expect(JSON.stringify(s)).not.toContain('rng');
  });

  it('refuses intents out of turn and lets the bot play its turn', () => {
    const s = new Session(CONFIG);
    if (s.isHumanTurn()) expect(s.submit({ type: 'endTurn' })).toEqual({ ok: true });
    expect(s.isHumanTurn()).toBe(false);
    expect(s.submit({ type: 'endTurn' })).toEqual({ ok: false, error: 'not_your_turn' });
    untilHuman(s);
    expect(s.isHumanTurn() || s.result !== null).toBe(true);
  });

  it('plays a whole match when the person only ends turns', () => {
    const s = new Session(CONFIG);
    for (let i = 0; i < 100 && !s.result; i++) {
      untilHuman(s);
      if (s.result) break;
      const own = s.view().turn.own;
      if (own && own.mustDiscard > 0) s.submit({ type: 'discard', card: s.view().hand[0]! });
      else s.submit({ type: 'endTurn' });
    }
    expect(s.result).not.toBeNull();
    expect(s.view().result).toEqual(s.result);
  });

  it('replays a recorded match to the same end', () => {
    const s = new Session(CONFIG);
    for (let i = 0; i < 200 && !s.result; i++) {
      untilHuman(s);
      if (s.result) break;
      const v = s.view();
      if (v.turn.own!.mustDiscard > 0) { s.submit({ type: 'discard', card: v.hand[0]! }); continue; }
      // Move the first unit that can, one step to the right, then end the turn.
      const u = v.units.find((x) => x.pos && x.moveLeft > 0);
      if (u?.pos) s.submit({ type: 'move', unit: u.id, to: { x: u.pos.x + 1, y: u.pos.y } });
      s.submit({ type: 'endTurn' });
    }
    expect(s.result).not.toBeNull();
    const again = Session.replay(CONFIG, s.intents());
    expect(again.result).toEqual(s.result);
    expect(again.turns()).toBe(s.turns());
    expect(again.view()).toEqual(s.view());
  });

  it('reports engine errors without changing the view', () => {
    const s = new Session(CONFIG);
    untilHuman(s);
    const before = s.view();
    const u = before.units[0]!;
    const r = s.submit({ type: 'move', unit: u.id, to: { x: 16, y: 10 } });
    expect(r.ok).toBe(false);
    expect(s.view()).toEqual(before);
  });

  it('records both sides: the recording replays to the same result, in a few kilobytes', () => {
    const s = new Session(CONFIG);
    const person = strongBot(7);
    let refused = 0;
    for (let i = 0; i < 20_000 && !s.result; i++) {
      if (!s.isHumanTurn()) {
        s.botStep();
        continue;
      }
      const v = s.view();
      const own = v.turn.own;
      const intent = refused >= 20 ? (own && own.mustDiscard > 0 ? { type: 'discard' as const, card: v.hand[0]! } : { type: 'endTurn' as const }) : person.next(v);
      const r = s.submit(intent);
      if (r.ok) refused = intent.type === 'endTurn' ? 0 : refused;
      else {
        refused++;
        person.rejected(r.error, intent);
      }
    }
    expect(s.result).not.toBeNull();
    const rec = s.recording();
    expect(rec.moves.length).toBe(s.moves);
    expect(replayRecording(rec).result).toEqual(s.result);
    expect(JSON.stringify(rec).length).toBeLessThan(40_000);
  });
});
