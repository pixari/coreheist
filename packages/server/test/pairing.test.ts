import { describe, expect, it } from 'vitest';
import { pair } from '../src/pairing.ts';

const NOW = 100_000;
const s = (id: string, rating = 1000, waited = 0, account: number | null = null) => ({ id, rating, account, since: NOW - waited * 1000 });
const ids = (...all: ReturnType<typeof s>[]) => pair(all, NOW).map((p) => p.map((x) => x.id).join('-'));

describe('pairing', () => {
  it('meets close ratings at once and leaves the odd one', () => {
    expect(ids(s('a'), s('b', 1080))).toEqual(['a-b']);
    expect(ids(s('a'))).toEqual([]);
    expect(ids(s('a', 1000, 3), s('b', 1000, 2), s('c', 1000, 1))).toEqual(['a-b']);
  });

  it('widens with the wait, for both', () => {
    expect(ids(s('a', 1000), s('b', 1300))).toEqual([]);
    expect(ids(s('a', 1000, 10), s('b', 1300, 1))).toEqual([]);
    expect(ids(s('a', 1000, 10), s('b', 1300, 7))).toEqual(['a-b']);
    expect(ids(s('a', 1000, 30), s('b', 2500, 30))).toEqual(['a-b']);
  });

  it('serves the one waiting longest first, with the closest rating', () => {
    expect(ids(s('new', 1010), s('old', 1000, 9), s('mid', 1090, 5))).toEqual(['old-new']);
    expect(ids(s('a', 1000, 9), s('b', 1500, 8), s('c', 1020, 7), s('d', 1480, 6))).toEqual(['a-c', 'b-d']);
  });

  it('never makes an account meet itself', () => {
    expect(ids(s('tab1', 1000, 40, 7), s('tab2', 1000, 40, 7))).toEqual([]);
    expect(ids(s('tab1', 1000, 40, 7), s('tab2', 1000, 39, 7), s('b', 1900, 38, 8))).toEqual(['tab1-b']);
  });
});
