import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import type { Room } from '@colyseus/sdk';
import { RateLimiter } from '../src/limits.ts';
import { MAX_MESSAGES_PER_SECOND } from '../src/room.ts';
import { attachMatches, matchServer } from '../src/server.ts';

const SETUP = { squad: ['runner', 'scout', 'guard'], deck: ['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit'] };
const quiet = (r: Room): void => {
  for (const t of ['seat', 'lobby', 'opponent', 'refused', 'view', 'clock']) r.onMessage(t, () => {});
};

describe('match server limits', () => {
  it('drops a client that floods messages, which then counts as away', async () => {
    const port = 40000 + Math.floor(Math.random() * 10000);
    const server = matchServer(undefined, { disconnectSeconds: 30 });
    await server.listen(port);
    try {
      const { Client } = await import('@colyseus/sdk');
      const r0 = await new Client(`ws://127.0.0.1:${port}`).create('match', { map: 'alpha' });
      const r1 = await new Client(`ws://127.0.0.1:${port}`).joinById(r0.roomId);
      quiet(r0);
      quiet(r1);
      const away: { connected: boolean }[] = [];
      r1.onMessage('opponent', (m: { connected: boolean }) => away.push(m));
      r0.reconnection.enabled = false;
      const left = new Promise<number>((res) => r0.onLeave((code: number) => res(code)));
      for (let i = 0; i <= MAX_MESSAGES_PER_SECOND * 2; i++) r0.send('intent', { type: 'endTurn' });
      expect(await left).not.toBe(1000);
      await new Promise((r) => setTimeout(r, 200));
      expect(away.some((m) => !m.connected)).toBe(true);
      await r1.leave();
    } finally {
      await server.gracefullyShutdown(false);
    }
  }, 20_000);

  it('pauses the turn clock of a player who drops on its own turn', async () => {
    const port = 40000 + Math.floor(Math.random() * 10000);
    const server = matchServer(undefined, { disconnectSeconds: 30, turnSeconds: 20 });
    await server.listen(port);
    try {
      const { Client } = await import('@colyseus/sdk');
      const rooms = [await new Client(`ws://127.0.0.1:${port}`).create('match', { map: 'alpha' })];
      rooms.push(await new Client(`ws://127.0.0.1:${port}`).joinById(rooms[0]!.roomId));
      const seats: number[] = [];
      const clocks: { side: number; ms: number; paused?: boolean }[][] = [[], []];
      rooms.forEach((r, i) => {
        quiet(r);
        r.onMessage('view', (v: { side: number }) => (seats[i] = v.side));
        r.onMessage('clock', (m: { side: number; ms: number; paused?: boolean }) => clocks[i]!.push(m));
        r.send('setup', SETUP);
      });
      await new Promise((r) => setTimeout(r, 500));
      const turnSide = clocks[0]!.at(-1)!.side;
      const mover = seats.indexOf(turnSide);
      const watcher = 1 - mover;
      rooms[mover]!.reconnection.enabled = false;
      await rooms[mover]!.leave(false);
      await new Promise((r) => setTimeout(r, 300));
      const last = clocks[watcher]!.at(-1)!;
      expect(last.side).toBe(turnSide);
      expect(last.paused).toBe(true);
      // The paused clock kept the time the turn had: nearly all of it.
      expect(last.ms).toBeGreaterThan(18_000);
      await rooms[watcher]!.leave();
    } finally {
      await server.gracefullyShutdown(false);
    }
  }, 20_000);

  it('limits matchmaking per address', async () => {
    const http = createServer((_req, res) => res.end('app'));
    await attachMatches(http, { matchmakeLimit: new RateLimiter(1, 0) });
    await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
    const port = (http.address() as AddressInfo).port;
    try {
      const { Client } = await import('@colyseus/sdk');
      const c = new Client(`ws://127.0.0.1:${port}`);
      const r = await c.create('match', { map: 'alpha' });
      quiet(r);
      await expect(c.create('match', { map: 'alpha' })).rejects.toThrow();
      await r.leave();
    } finally {
      http.close();
    }
  }, 20_000);
});
