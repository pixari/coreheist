import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from '@colyseus/core';
import { matchServer } from '../src/server.ts';
import { emulateMatch } from '../src/emulated.ts';

const PORT = 20000 + Math.floor(Math.random() * 20000);
const ENDPOINT = `ws://127.0.0.1:${PORT}`;
let server: Server;

beforeAll(async () => {
  server = matchServer();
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
  }, 60_000);

  it('survive a dropped connection', async () => {
    const [a, b] = await emulateMatch(ENDPOINT, 21, { map: 'bravo', dropAtTurn: 2 });
    expect(b.reconnected).toBe(true);
    expect(b.side).toBe(1);
    expect(a.result).not.toBeNull();
    expect(b.result).toEqual(a.result);
    expect([...a.problems, ...b.problems]).toEqual([]);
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
