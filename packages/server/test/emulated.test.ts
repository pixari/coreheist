import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from '@colyseus/core';
import { matchServer } from '../src/server.ts';
import { emulateMatch } from '../src/emulated.ts';
import type { StoredMatch } from '../src/recordings.ts';
import { replayRecording } from '@coreheist/rules';

const recorded: StoredMatch[] = [];

const PORT = 20000 + Math.floor(Math.random() * 20000);
const ENDPOINT = `ws://127.0.0.1:${PORT}`;
let server: Server;

beforeAll(async () => {
  server = matchServer(undefined, { record: (m) => recorded.push(m), disconnectSeconds: 2 });
  await server.listen(PORT);
});
afterAll(async () => {
  await server.gracefullyShutdown(false);
});

describe('emulated players through the real server', () => {
  it('play a whole match, each seeing only its own seat', async () => {
    const [a, b] = await emulateMatch(ENDPOINT, 11, { map: 'alpha' });
    expect(a.side).toBe(0);
    expect(b.side).toBe(1);
    expect(a.result).not.toBeNull();
    expect(b.result).toEqual(a.result);
    expect([...a.problems, ...b.problems]).toEqual([]);
    // The server recorded the match, and the recording replays to the same result.
    const rec = recorded.find((m) => m.recording.result && JSON.stringify(m.recording.result) === JSON.stringify(a.result));
    expect(rec?.mode).toBe('online');
    if (rec) expect(replayRecording(rec.recording).result).toEqual(a.result);
  }, 60_000);

  it('survive a dropped connection', async () => {
    const [a, b] = await emulateMatch(ENDPOINT, 21, { map: 'bravo', dropAtTurn: 2 });
    expect(b.reconnected).toBe(true);
    expect(b.side).toBe(1);
    expect(a.result).not.toBeNull();
    expect(b.result).toEqual(a.result);
    expect([...a.problems, ...b.problems]).toEqual([]);
  }, 60_000);

  it('a player who stays away longer than its disconnect time loses by forfeit', async () => {
    const [a, b] = await emulateMatch(ENDPOINT, 31, { map: 'alpha', dropAtTurn: 2, stayAway: true });
    await new Promise((r) => setTimeout(r, 2500));
    expect(b.reconnected).toBe(false);
    const rec = recorded.find((m) => m.recording.result?.reason === 'forfeit');
    expect(rec?.recording.result?.winner).toBe(a.side);
    if (rec) expect(replayRecording(rec.recording).result?.reason).toBe('forfeit');
  }, 60_000);

  it('run many matches at once', async () => {
    const all = await Promise.all(Array.from({ length: 10 }, (_, i) => emulateMatch(ENDPOINT, 100 + i)));
    for (const [a, b] of all) {
      expect(a.result).not.toBeNull();
      expect(b.result).toEqual(a.result);
      expect([...a.problems, ...b.problems]).toEqual([]);
    }
  }, 120_000);
});

describe('turn timer', () => {
  it('ends the turn of a player who does nothing', async () => {
    const port = PORT + 1;
    const quick = matchServer(undefined, { turnSeconds: 0.3 });
    await quick.listen(port);
    try {
      const { Client } = await import('@colyseus/sdk');
      const c0 = new Client(`ws://127.0.0.1:${port}`);
      const c1 = new Client(`ws://127.0.0.1:${port}`);
      const setup = { squad: ['runner', 'scout', 'guard'], deck: ['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit'] };
      const r0 = await c0.create('match', { map: 'alpha' });
      const r1 = await c1.joinById(r0.roomId);
      const clocks: { side: number; ms: number }[] = [];
      const turns: string[] = [];
      for (const r of [r0, r1]) {
        r.onMessage('seat', () => {});
        r.onMessage('lobby', () => {});
        r.onMessage('opponent', () => {});
        r.onMessage('refused', () => {});
      }
      r1.onMessage('view', () => {});
      r0.onMessage('clock', (m: { side: number; ms: number }) => clocks.push(m));
      r1.onMessage('clock', () => {});
      r0.onMessage('view', (v: { turn: { side: number }; turnNumber?: unknown }) => turns.push(String(v.turn.side)));
      r0.send('setup', setup);
      r1.send('setup', setup);
      await new Promise((r) => setTimeout(r, 1500));
      // Nobody played: the clock still moved the match through several turns.
      expect(clocks.length).toBeGreaterThanOrEqual(3);
      expect(clocks[0]?.ms).toBe(300);
      expect(new Set(clocks.map((c) => c.side)).size).toBe(2);
      await Promise.all([r0.leave(), r1.leave()]);
    } finally {
      await quick.gracefullyShutdown(false);
    }
  }, 20_000);
});

describe('call signs', () => {
  it('shares each seat\'s call sign and ignores typed names', async () => {
    const port = PORT + 7;
    const server = matchServer();
    await server.listen(port);
    try {
      const { Client } = await import('@colyseus/sdk');
      const setup = { squad: ['runner', 'scout', 'guard'], deck: ['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit'] };
      const r0 = await new Client(`ws://127.0.0.1:${port}`).create('match', { map: 'alpha' });
      const r1 = await new Client(`ws://127.0.0.1:${port}`).joinById(r0.roomId);
      let names: (string | null)[] = [];
      for (const r of [r0, r1]) for (const t of ['seat', 'lobby', 'opponent', 'refused', 'view', 'clock']) r.onMessage(t, () => {});
      r0.onMessage('players', (m: { names: (string | null)[] }) => { names = m.names; });
      r1.onMessage('players', () => {});
      r0.send('setup', { ...setup, name: 'Silent Fox 27' });
      r1.send('setup', { ...setup, name: '<script>alert(1)</script>' });
      await new Promise((r) => setTimeout(r, 400));
      expect(names).toEqual(['Silent Fox 27', null]);
      await Promise.all([r0.leave(), r1.leave()]);
    } finally {
      await server.gracefullyShutdown(false);
    }
  }, 20_000);
});

describe('rematch', () => {
  it('starts a new match in the same room, sides swapped, when both ask', async () => {
    const port = PORT + 8;
    const server = matchServer();
    await server.listen(port);
    try {
      const { Client } = await import('@colyseus/sdk');
      const setup = { squad: ['runner', 'scout', 'guard'], deck: ['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit'] };
      const r0 = await new Client(`ws://127.0.0.1:${port}`).create('match', { map: 'alpha' });
      const r1 = await new Client(`ws://127.0.0.1:${port}`).joinById(r0.roomId);
      const seats: number[][] = [[], []];
      const views: { result: unknown }[][] = [[], []];
      const asked: unknown[] = [];
      for (const [i, r] of [r0, r1].entries()) {
        for (const t of ['lobby', 'opponent', 'refused', 'clock', 'players']) r.onMessage(t, () => {});
        r.onMessage('seat', (m: { side: number }) => seats[i]!.push(m.side));
        r.onMessage('view', (v: { result: unknown }) => views[i]!.push(v));
        r.onMessage('rematch', (m: unknown) => { if (i === 0) asked.push(m); });
      }
      r0.send('setup', setup);
      r1.send('setup', setup);
      await new Promise((r) => setTimeout(r, 300));
      r0.send('intent', { type: 'concede' });
      await new Promise((r) => setTimeout(r, 300));
      expect(views[0]!.at(-1)?.result).toBeTruthy();
      r0.send('rematch', true);
      await new Promise((r) => setTimeout(r, 200));
      expect(asked.at(-1)).toEqual({ asked: [true, false] });
      r1.send('rematch', true);
      await new Promise((r) => setTimeout(r, 300));
      expect(asked.at(-1)).toMatchObject({ started: true });
      // The host was seat 0; each seat is told its new side, the other one.
      expect(seats[0]!.at(-1)).toBe(1);
      expect(seats[1]!.at(-1)).toBe(0);
      expect(views[0]!.at(-1)?.result).toBeNull();
      expect(views[1]!.at(-1)?.result).toBeNull();
      await Promise.all([r0.leave(), r1.leave()]);
    } finally {
      await server.gracefullyShutdown(false);
    }
  }, 20_000);

  it('is refused once the opponent has left', async () => {
    const port = PORT + 9;
    const server = matchServer();
    await server.listen(port);
    try {
      const { Client } = await import('@colyseus/sdk');
      const setup = { squad: ['runner', 'scout', 'guard'], deck: ['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit'] };
      const r0 = await new Client(`ws://127.0.0.1:${port}`).create('match', { map: 'alpha' });
      const r1 = await new Client(`ws://127.0.0.1:${port}`).joinById(r0.roomId);
      const refused: string[] = [];
      for (const r of [r0, r1]) for (const t of ['lobby', 'opponent', 'clock', 'players', 'seat', 'view', 'rematch']) r.onMessage(t, () => {});
      r0.onMessage('refused', (m: { error: string }) => refused.push(m.error));
      r1.onMessage('refused', () => {});
      r0.send('setup', setup);
      r1.send('setup', setup);
      await new Promise((r) => setTimeout(r, 300));
      r1.send('intent', { type: 'concede' });
      await new Promise((r) => setTimeout(r, 200));
      await r1.leave();
      r0.send('rematch', true);
      await new Promise((r) => setTimeout(r, 200));
      expect(refused).toContain('opponent_left');
      await r0.leave();
    } finally {
      await server.gracefullyShutdown(false);
    }
  }, 20_000);
});

describe('quick signals', () => {
  it('relays listed signals to both seats, at most one per seat every few seconds', async () => {
    const port = PORT + 10;
    const server = matchServer();
    await server.listen(port);
    try {
      const { Client } = await import('@colyseus/sdk');
      const setup = { squad: ['runner', 'scout', 'guard'], deck: ['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit'] };
      const r0 = await new Client(`ws://127.0.0.1:${port}`).create('match', { map: 'alpha' });
      const r1 = await new Client(`ws://127.0.0.1:${port}`).joinById(r0.roomId);
      const got: unknown[] = [];
      for (const r of [r0, r1]) for (const t of ['seat', 'lobby', 'opponent', 'refused', 'view', 'clock', 'players']) r.onMessage(t, () => {});
      r0.onMessage('signal', () => {});
      r1.onMessage('signal', (m: unknown) => got.push(m));
      r0.send('setup', setup);
      r1.send('setup', setup);
      await new Promise((r) => setTimeout(r, 300));
      r0.send('signal', 'luck');
      r0.send('signal', 'nice');
      r0.send('signal', 'you are bad');
      await new Promise((r) => setTimeout(r, 300));
      expect(got).toEqual([{ side: 0, id: 'luck' }]);
      await Promise.all([r0.leave(), r1.leave()]);
    } finally {
      await server.gracefullyShutdown(false);
    }
  }, 20_000);
});
