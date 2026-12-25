import { describe, expect, it } from 'vitest';
import { Tally } from '../src/match/tally.ts';

function setup(kept = false) {
  const sent: string[] = [];
  const memory = { get: () => kept, set: (v: boolean) => void (kept = v) };
  const open = (): Tally => new Tally((event, { mode }) => sent.push(`${event} ${mode}`), memory);
  return { sent, open };
}

describe('counting matches', () => {
  it('counts one start and one finish per match, however many moves and redraws', () => {
    const { sent, open } = setup();
    const t = open();
    t.next();
    t.moved('bot');
    t.moved('bot');
    t.ended('bot');
    t.ended('bot');
    t.next();
    t.moved('online');
    expect(sent).toEqual(['match-started bot', 'match-finished bot', 'match-started online']);
  });

  it('does not count a match the person never moved in', () => {
    const { sent, open } = setup();
    const t = open();
    t.next();
    t.ended('online');
    expect(sent).toEqual([]);
  });

  it('does not count the start again after a reload, but counts the finish', () => {
    const { sent, open } = setup();
    const before = open();
    before.next();
    before.moved('online');
    const after = open();
    after.resume();
    after.moved('online');
    after.ended('online');
    expect(sent).toEqual(['match-started online', 'match-finished online']);
  });

  it('counts the start after a reload that came before the first move', () => {
    const { sent, open } = setup();
    open().next();
    const after = open();
    after.resume();
    after.moved('online');
    expect(sent).toEqual(['match-started online']);
  });
});
