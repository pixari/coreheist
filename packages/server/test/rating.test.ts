import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import type { PlayedMatch, PlayedSeat } from '../src/accounts/history.ts';
import { ratingChange } from '../src/accounts/rating.ts';
import { AccountStore } from '../src/accounts/store.ts';

const HOUR = 3_600_000;
const at = (value: number, matches = 0) => ({ value, matches });

describe('the formula', () => {
  it('moves equals by half the step, and surprises more', () => {
    expect([1, 0.5, 0].map((s) => ratingChange(at(1000), at(1000), s as 0 | 0.5 | 1))).toEqual([20, 0, -20]);
    expect([1, 0.5, 0].map((s) => ratingChange(at(1000), at(1200), s as 0 | 0.5 | 1))).toEqual([30, 10, -10]);
    expect([1, 0.5, 0].map((s) => ratingChange(at(1000), at(800), s as 0 | 0.5 | 1))).toEqual([10, -10, -30]);
  });

  it('halves the step after 20 matches', () => {
    expect(ratingChange(at(1000, 19), at(1000), 1)).toBe(20);
    expect(ratingChange(at(1000, 20), at(1000), 1)).toBe(10);
  });
});

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'rating-'));
  const store = new AccountStore(dir);
  let ids = 0;
  const account = () => store.create({ loginId: `TESTTEST000${ids++}`, passwordHash: 'x', name: 'Silent Fox 27', createdAt: 0 })!;
  const seat = (key: number | null, kind: PlayedSeat['kind'] = key === null ? 'guest' : 'account'): PlayedSeat => ({ kind, account: key, name: null, squad: ['runner', 'scout', 'guard'] });
  const match = (a: number | null, b: number | null, endedAt: number, over: Partial<PlayedMatch> = {}): PlayedMatch => ({
    id: `m${ids++}`, mode: 'online', build: 'test', endedAt, map: 'alpha', modifier: 'none', winner: 0, reason: 'capture', turn: 9, seats: [seat(a), seat(b)], ...over,
  });
  const rating = (loginId: string) => { const a = store.byLoginId(loginId)!; return [a.rating, a.rated]; };
  return { dir, store, account, seat, match, rating };
}

describe('ratings and kept matches', () => {
  it('move together with the match, once', () => {
    const { store, account, match, rating } = setup();
    const [a, b] = [account(), account()];
    const m = match(a.key, b.key, HOUR);
    expect(store.addMatch(m)).toEqual([{ change: 20, rating: at(1020, 1) }, { change: -20, rating: at(980, 1) }]);
    expect(store.addMatch(m)).toBeNull();
    expect([rating(a.loginId), rating(b.loginId)]).toEqual([[1020, 1], [980, 1]]);
    expect(store.history(a.key, null, 5)[0]?.rated).toEqual({ change: 20, rating: 1020 });
    // A draw between unequal players moves them closer.
    expect(store.addMatch(match(a.key, b.key, 2 * HOUR, { winner: null, reason: 'draw' }))?.map((x) => x.change)).toEqual([-2, 2]);
  });

  it('stay for guests, the bot and a player against itself', () => {
    const { store, account, seat, match, rating } = setup();
    const a = account();
    expect(store.addMatch(match(a.key, null, 1))).toBeNull();
    expect(store.addMatch(match(a.key, null, 2, { mode: 'bot', seats: [seat(a.key), seat(null, 'bot')] }))).toBeNull();
    expect(store.addMatch(match(a.key, a.key, 3))).toBeNull();
    expect(rating(a.loginId)).toEqual([1000, 0]);
    expect(store.history(a.key, null, 5).every((h) => h.rated === null)).toBe(true);
  });

  it('count three matches a day for the same two players, whoever hosts', () => {
    const { store, account, match } = setup();
    const [a, b, c] = [account(), account(), account()];
    const played = [store.addMatch(match(a.key, b.key, HOUR)), store.addMatch(match(b.key, a.key, 2 * HOUR)), store.addMatch(match(a.key, b.key, 3 * HOUR))];
    expect(played.every(Boolean)).toBe(true);
    expect(store.pairOpen(b.key, a.key, 4 * HOUR)).toBe(false);
    expect(store.addMatch(match(a.key, b.key, 4 * HOUR))).toBeNull();
    expect(store.history(a.key, null, 5)).toHaveLength(4);
    expect(store.addMatch(match(a.key, c.key, 5 * HOUR))).not.toBeNull();
    // A day after the first one there is room for one more.
    expect(store.pairOpen(a.key, b.key, 25 * HOUR)).toBe(true);
  });

  it('are worked out for the matches kept before there were ratings', () => {
    const { dir, store, account, match, rating } = setup();
    const [a, b] = [account(), account()];
    store.addMatch(match(a.key, b.key, HOUR));
    store.addMatch(match(a.key, b.key, 2 * HOUR));
    const before = [rating(a.loginId), rating(b.loginId)];
    store.close();
    // The file as the version before left it.
    const db = new Database(join(dir, 'accounts.db'));
    db.exec('ALTER TABLE accounts DROP COLUMN rating; ALTER TABLE accounts DROP COLUMN rated; ALTER TABLE match_players DROP COLUMN rating; ALTER TABLE match_players DROP COLUMN rating_change;');
    db.pragma('user_version = 3');
    db.close();
    const again = new AccountStore(dir);
    const now = (id: string) => { const x = again.byLoginId(id)!; return [x.rating, x.rated]; };
    expect([now(a.loginId), now(b.loginId)]).toEqual(before);
    again.close();
    rmSync(dir, { recursive: true });
  });
});
