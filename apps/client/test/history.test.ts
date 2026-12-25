import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import { apply, createMatch, Recorder } from '@coreheist/rules';
import type { CardId, ClassId, MatchConfig, Recording } from '@coreheist/rules';
import type { HistoryEntry } from '@coreheist/server';
import { emulateMatch } from '@coreheist/server/emulated';
import { describe, expect, it } from 'vitest';
import { PASSWORD, start } from './live-server.ts';

const SQUAD: ClassId[] = ['runner', 'scout', 'guard'];
const OTHER_SQUAD: ClassId[] = ['runner', 'runner', 'scout'];
const DECK: CardId[] = ['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit'];

/** A seat that keeps every message it gets. */
function listen(room: Room): { texts: string[]; next: (type: string) => Promise<unknown> } {
  const texts: string[] = [];
  const waiting: { type: string; done: (m: unknown) => void }[] = [];
  room.onMessage('*', (type, message) => {
    texts.push(JSON.stringify([type, message]));
    for (const w of waiting.filter((x) => x.type === type)) {
      waiting.splice(waiting.indexOf(w), 1);
      w.done(message);
    }
  });
  return { texts, next: (type) => new Promise((done) => waiting.push({ type, done })) };
}

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 150));

/** A match against the bot that side 0 gives up at once. */
function conceded(): Recording {
  const config: MatchConfig = { seed: 5, map: 'alpha', squads: [SQUAD, SQUAD], decks: [DECK, DECK] };
  const recorder = new Recorder(config);
  const intent = { type: 'concede' } as const;
  const out = apply(createMatch(config), 0, intent);
  if (!out.ok) throw new Error(out.error);
  recorder.push(0, intent);
  return recorder.recording(out.state.result);
}

describe('match history', () => {
  it('names the players, keeps the match for both, and never tells an ID or the other squad', async () => {
    const { base, player, recorded } = await start();
    const [ada, bob] = [await player(), await player()];
    const a = await new Client(base, { headers: ada.headers }).create('match', { map: 'alpha', modifier: 'night' });
    const heardA = listen(a);
    const b = await new Client(base, { headers: bob.headers }).joinById(a.roomId);
    const heardB = listen(b);
    // A signed-in player can't take another name.
    a.send('setup', { squad: SQUAD, deck: DECK, name: bob.name });
    b.send('setup', { squad: OTHER_SQUAD, deck: DECK });
    await settle();
    b.send('intent', { type: 'concede' });
    await settle();
    const fresh = { value: 1000, matches: 0 };
    expect(heardB.texts).toContain(JSON.stringify(['players', { names: [ada.name, bob.name], ratings: [fresh, fresh], counts: 'yes' }]));
    expect(heardA.texts).toContain(JSON.stringify(['rated', { moves: [{ change: 20, rating: { value: 1020, matches: 1 } }, { change: -20, rating: { value: 980, matches: 1 } }] }]));
    for (const p of [ada, bob]) {
      const all = [...heardA.texts, ...heardB.texts].join('\n');
      expect(all).not.toContain(p.id);
      expect(all).not.toContain(p.id.replaceAll('-', ''));
    }

    const [mine, theirs] = [await ada.history(), await bob.history()];
    expect(mine.next).toBeNull();
    expect(mine.matches).toEqual([
      expect.objectContaining({ id: recorded[0]!.id, mode: 'online', map: 'alpha', night: true, outcome: 'win', reason: 'forfeit', squad: SQUAD, opponent: { kind: 'player', name: bob.name } }),
    ]);
    expect(theirs.matches[0]).toMatchObject({ outcome: 'loss', squad: OTHER_SQUAD, opponent: { kind: 'player', name: ada.name } });
    expect(Object.keys(mine.matches[0]!).sort()).toEqual(['endedAt', 'id', 'map', 'mode', 'night', 'opponent', 'outcome', 'rated', 'reason', 'squad', 'turn']);

    // A rematch in the same room, with the sides swapped, is a match of its own.
    a.send('rematch', true);
    b.send('rematch', true);
    await settle();
    a.send('intent', { type: 'concede' });
    await settle();
    expect((await ada.history()).matches.map((m) => m.outcome)).toEqual(['loss', 'win']);
    expect((await bob.history()).matches.map((m) => m.outcome)).toEqual(['win', 'loss']);
    expect(new Set(recorded.map((m) => m.id)).size).toBe(2);
    // The rematch starts from the new ratings, and the sides have swapped with the players.
    expect(heardA.texts).toContain(JSON.stringify(['players', { names: [bob.name, ada.name], ratings: [{ value: 980, matches: 1 }, { value: 1020, matches: 1 }], counts: 'yes' }]));
    expect((await ada.history()).matches.map((m) => m.rated)).toEqual([{ change: -22, rating: 998 }, { change: 20, rating: 1020 }]);
    await Promise.all([a.leave(), b.leave()]);
  });

  it('plays guests by their call sign and gives them no history', async () => {
    const { base, call, player } = await start();
    const ada = await player();
    const [a, b] = await emulateMatch(base, 3, { map: 'alpha', headers: [ada.headers, {}] });
    expect(a.result).not.toBeNull();
    expect(b.names).toEqual([ada.name, null]);
    expect((await ada.history()).matches).toMatchObject([{ opponent: { kind: 'guest', name: null } }]);
    expect((await call('GET', '/api/account/matches', {})).status).toBe(401);
  }, 60_000);

  it('takes a page of another site for a guest, and does not let it ask for matches', async () => {
    const { accounts, base, player } = await start();
    const ada = await player();
    const foreign = { ...ada.headers, origin: 'https://elsewhere.example' };
    const host = new URL(base).host;
    expect(accounts.seatedBy({ ...ada.headers, host })?.name).toBe(ada.name);
    expect(accounts.seatedBy({ ...foreign, host })).toBeNull();
    expect(accounts.seatedBy({ cookie: ada.headers.cookie, origin: null, host })).toBeNull();
    const asked = await fetch(`${base}/matchmake/create/match`, { method: 'POST', headers: { ...foreign, 'content-type': 'application/json' }, body: '{}' });
    expect(asked.status).toBe(403);
    expect(asked.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('counts staying away as a loss by forfeit', async () => {
    const { base, player } = await start(1);
    const [ada, bob] = [await player(), await player()];
    await emulateMatch(base, 31, { map: 'alpha', dropAtTurn: 2, stayAway: true, headers: [ada.headers, bob.headers] });
    await new Promise((r) => setTimeout(r, 1500));
    expect((await ada.history()).matches).toMatchObject([{ outcome: 'win', reason: 'forfeit' }]);
    expect((await bob.history()).matches).toMatchObject([{ outcome: 'loss', reason: 'forfeit' }]);
  }, 60_000);

  it('frees the seat and the name of a player who goes before the start', async () => {
    const { base, player } = await start();
    const [ada, bob] = [await player(), await player()];
    const a = await new Client(base, { headers: ada.headers }).create('match', { map: 'alpha' });
    a.onMessage('*', () => {});
    a.send('setup', { squad: SQUAD, deck: DECK });
    const b = await new Client(base, { headers: bob.headers }).joinById(a.roomId);
    b.onMessage('*', () => {});
    await settle();
    await a.leave();
    const c = await new Client(base).joinById(b.roomId);
    const heard = listen(c);
    await settle();
    expect(heard.texts).toContain(JSON.stringify(['seat', { side: 0, map: 'alpha', modifier: 'none', found: false }]));
    expect(heard.texts).toContain(JSON.stringify(['players', { names: [null, bob.name], ratings: [null, { value: 1000, matches: 0 }], counts: 'no' }]));
    await Promise.all([b.leave(), c.leave()]);
  });

  it('keeps a match against the bot only if it replays to its result', async () => {
    const { call, player } = await start();
    const ada = await player();
    const rec = conceded();
    const send = (recording: unknown, headers: Record<string, string> = ada.headers) =>
      call('POST', '/api/matches', headers, { build: 'test', startedAt: new Date().toISOString(), recording });
    await send({ ...rec, result: { ...rec.result, winner: 0 } });
    await send(rec, {});
    expect((await ada.history()).matches).toEqual([]);
    await send(rec);
    expect((await ada.history()).matches).toMatchObject([{ mode: 'bot', outcome: 'loss', reason: 'forfeit', opponent: { kind: 'bot', name: null } }]);
  });

  it('pages from the newest and refuses a page it did not name', async () => {
    const { accounts, call, player } = await start();
    const ada = await player();
    const me = accounts.seatedBy({ origin: ada.headers.origin, host: new URL(ada.headers.origin).host, cookie: ada.headers.cookie })!;
    // Two matches in the same instant: the ID decides, and none is lost between pages.
    for (let i = 0; i < 45; i++) {
      accounts.played({
        id: `m${String(i).padStart(2, '0')}`, mode: 'bot', build: 'test', endedAt: 1000 + Math.floor(i / 2), map: 'alpha', modifier: 'none', winner: null, reason: 'draw', turn: 16,
        seats: [{ kind: 'account', account: me.key, name: null, squad: SQUAD }, { kind: 'bot', account: null, name: null, squad: SQUAD }],
      });
    }
    const ids: string[] = [];
    let next: string | null = '';
    while (next !== null) {
      const page: { matches: HistoryEntry[]; next: string | null } = await ada.history(next);
      ids.push(...page.matches.map((m) => m.id));
      next = page.next;
    }
    expect(ids).toEqual(Array.from({ length: 45 }, (_, i) => `m${String(44 - i).padStart(2, '0')}`));
    expect((await call('GET', '/api/account/matches?before=nonsense', ada.headers)).status).toBe(400);
  });

  it('forgets a deleted account without taking the match from the other player', async () => {
    const { base, call, player } = await start();
    const [ada, bob] = [await player(), await player()];
    await emulateMatch(base, 8, { map: 'alpha', headers: [ada.headers, bob.headers] });
    expect((await call('DELETE', '/api/account', bob.headers, { password: PASSWORD })).status).toBeLessThan(300);
    expect((await ada.history()).matches).toMatchObject([{ opponent: { kind: 'deleted', name: null } }]);
  }, 60_000);
});
