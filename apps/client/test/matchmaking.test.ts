import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import { EmulatedPlayer } from '@coreheist/server/emulated';
import { describe, expect, it } from 'vitest';
import { start } from './live-server.ts';

const message = <T>(room: Room, type: string): Promise<T> => new Promise((r) => room.onMessage(type, r));

/** Someone in the queue, and what the queue tells them. */
async function searching(base: string, headers: Record<string, string> = {}) {
  const room = await new Client(base, { headers }).joinOrCreate('queue');
  const counts: number[] = [];
  room.onMessage('searching', (m: { players: number }) => counts.push(m.players));
  return { room, counts, found: message<{ match: string }>(room, 'found') };
}

describe('finding an opponent', () => {
  it('brings two players to the same match, rated when both have an account', async () => {
    const { base, player } = await start();
    const [ada, bob] = [await player(), await player()];
    const two = await Promise.all([ada, bob].map((p, i) => new EmulatedPlayer({ endpoint: base, seed: 40 + i, search: true, headers: p.headers }).connect()));
    const [a, b] = await Promise.all(two.map((p) => p.finished));
    expect(a!.result).toEqual(b!.result);
    expect([a!.side, b!.side].sort()).toEqual([0, 1]);
    await Promise.all(two.map((p) => p.leave()));
    const [mine] = (await ada.history()).matches;
    expect(mine).toMatchObject({ mode: 'online', opponent: { kind: 'player', name: bob.name } });
    expect(mine!.map).toMatch(/^gen-/);
    expect(mine!.rated).not.toBeNull();
  }, 60_000);

  it('says how many are searching, and never pairs an account with itself', async () => {
    const { base, player } = await start();
    const ada = await player();
    const [one, two] = [await searching(base, ada.headers), await searching(base, ada.headers)];
    await new Promise((r) => setTimeout(r, 2300));
    expect(one.counts.at(-1)).toBe(2);
    await two.room.leave();
    await new Promise((r) => setTimeout(r, 1200));
    expect(one.counts.at(-1)).toBe(1);
    // A guest comes: now there is a match.
    const guest = await searching(base);
    expect(await one.found).toEqual(await guest.found);
  }, 20_000);

  it('sends back to searching whoever is left before the start', async () => {
    const { base } = await start(1, 2);
    const [one, two] = [await searching(base), await searching(base)];
    const { match } = await one.found;
    await two.found;
    // The other never comes.
    const alone = await new Client(base).joinById(match);
    alone.onMessage('*', () => {});
    const left = new Promise((r) => alone.onLeave(r));
    await message(alone, 'noshow');
    await left;

    // The other comes, and goes at once.
    const [three, four] = [await searching(base), await searching(base)];
    const next = (await three.found).match;
    await four.found;
    const [a, b] = [await new Client(base).joinById(next), await new Client(base).joinById(next)];
    for (const r of [a, b]) r.onMessage('*', () => {});
    const told = message(a, 'noshow');
    await b.leave();
    await told;
  }, 20_000);

  it('finds a match for each of 100 players searching at once', async () => {
    const { base } = await start();
    const all = Array.from({ length: 100 }, (_, i) => new EmulatedPlayer({ endpoint: base, seed: 900 + i, search: true }));
    await Promise.all(all.map((p) => p.connect()));
    const reports = await Promise.all(all.map((p) => p.finished));
    expect(reports.flatMap((r) => r.problems)).toEqual([]);
    expect(reports.filter((r) => r.side === 0)).toHaveLength(50);
    expect(reports.every((r) => r.result)).toBe(true);
    await Promise.all(all.map((p) => p.leave()));
  }, 120_000);
});
