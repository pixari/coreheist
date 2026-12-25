import { describe, expect, it, vi } from 'vitest';
import { createHistory } from '../src/app/history.ts';
import { historyApi } from '../src/match/history.ts';
import { changeText, countsText, ratingText } from '../src/match/rating.ts';
import type { HistoryPage, PastMatch } from '../src/match/history.ts';
import { howItEnded, opponentName, when } from '../src/screens/history/words.ts';

const match = (id: string): PastMatch => ({ id, mode: 'bot', endedAt: 1, map: 'alpha', night: false, outcome: 'win', reason: 'capture', turn: 3, squad: ['runner', 'scout', 'guard'], rated: null, opponent: { kind: 'bot', name: null } });
const page = (ids: string[], next: string | null): HistoryPage => ({ ok: true, matches: ids.map(match), next });

describe('match history on this device', () => {
  it('reads page after page, and starts again when opened again', async () => {
    const api = vi.fn(async (before: string | null) => (before === null ? page(['c', 'b'], 'x') : page(['a'], null)));
    const h = createHistory(api, vi.fn());
    await h.open();
    expect(h.state.value).toMatchObject({ more: true, status: 'ready' });
    await h.more();
    expect(api).toHaveBeenLastCalledWith('x');
    expect(h.state.value.matches.map((m) => m.id)).toEqual(['c', 'b', 'a']);
    expect(h.state.value.more).toBe(false);
    await h.open();
    expect(h.state.value.matches.map((m) => m.id)).toEqual(['c', 'b']);
  });

  it('keeps what it has after a failure and tries the same page again', async () => {
    const answers: HistoryPage[] = [page(['b'], 'x'), { ok: false, error: 'offline' }, page(['a'], null)];
    const h = createHistory(async () => answers.shift()!, vi.fn());
    await h.open();
    await h.more();
    expect(h.state.value).toMatchObject({ status: 'failed', matches: [{ id: 'b' }] });
    await h.more();
    expect(h.state.value.matches.map((m) => m.id)).toEqual(['b', 'a']);
  });

  it('drops the answer to an earlier opening', async () => {
    const waiting: ((p: HistoryPage) => void)[] = [];
    const h = createHistory(() => new Promise((r) => waiting.push(r)), vi.fn());
    const first = h.open();
    const second = h.open();
    waiting[1]!(page(['mine'], null));
    waiting[0]!(page(['old'], null));
    await Promise.all([first, second]);
    expect(h.state.value.matches.map((m) => m.id)).toEqual(['mine']);
  });

  it('says when the server has signed the player out', async () => {
    const signedOut = vi.fn();
    await createHistory(async () => ({ ok: false, error: 'signed_out' }), signedOut).open();
    expect(signedOut).toHaveBeenCalledOnce();
  });

  it('asks the server and survives one that is not ours', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ matches: [match('a')], next: '1_a' })));
    expect(await historyApi(fetch)('2_b')).toEqual(page(['a'], '1_a'));
    expect(fetch).toHaveBeenCalledWith('/api/account/matches?before=2_b');
    expect(await historyApi(async () => new Response('<html>'))(null)).toEqual({ ok: false, error: 'unavailable' });
    expect(await historyApi(() => Promise.reject(new Error('down')))(null)).toEqual({ ok: false, error: 'offline' });
  });

  it('puts a match in words', () => {
    expect(howItEnded({ reason: 'forfeit', outcome: 'win' })).toBe('They gave up');
    expect(howItEnded({ reason: 'draw', outcome: 'draw' })).toBe('Nobody won');
    expect(opponentName({ kind: 'guest', name: null })).toBe('Guest');
    expect(opponentName({ kind: 'deleted', name: null })).toBe('Deleted player');
    const now = new Date(2026, 11, 24, 18).getTime();
    expect([0, 5, 180, 60 * 24 * 5].map((min) => when(now - min * 60_000, now))).toEqual(['Just now', '5 min ago', '3 h ago', '19 Dec']);
    expect(when(new Date(2025, 0, 2).getTime(), now)).toBe('2 Jan 2025');
  });
});

describe('ratings in words', () => {
  it('mark what is uncertain and what counts', () => {
    expect(ratingText({ value: 1064, matches: 19 })).toBe('1064?');
    expect(ratingText({ value: 1064, matches: 20 })).toBe('1064');
    expect([18, 0, -7].map(changeText)).toEqual(['+18', '±0', '−7']);
    expect(countsText('yes')).toBe('Rated match');
    expect(countsText('limit')).toMatch(/^Not rated/);
    expect(countsText('no')).toBeNull();
  });
});
