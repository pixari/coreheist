import { emulateMatch } from '@coreheist/server/emulated';
import { describe, expect, it } from 'vitest';
import { start } from './live-server.ts';

describe('match history under load', () => {
  it('gets every history right with 100 matches at once', async () => {
    const { base, player } = await start();
    const players: Awaited<ReturnType<typeof player>>[] = [];
    for (let i = 0; i < 20; i++) players.push(await player());
    const pairs = Array.from({ length: 100 }, (_, i) => [i % 20, (i + 1 + (i % 7)) % 20] as const);
    const all = await Promise.all(pairs.map(([x, y], i) => emulateMatch(base, 500 + i * 3, { headers: [players[x]!.headers, players[y]!.headers] })));
    const expected = players.map(() => [] as string[]);
    for (const [i, [x, y]] of pairs.entries()) {
      const [a, b] = all[i]!;
      expect([...a.problems, ...b.problems]).toEqual([]);
      const { winner, reason, turn } = a.result!;
      const line = (won: boolean, against: number): string => `${winner === null ? 'draw' : won ? 'win' : 'loss'} ${reason} ${turn} ${players[against]!.name}`;
      expected[x]!.push(line(winner === 0, y));
      expected[y]!.push(line(winner === 1, x));
    }
    for (const [i, p] of players.entries()) {
      const { matches, next } = await p.history();
      expect(next).toBeNull();
      expect(matches.map((m) => `${m.outcome} ${m.reason} ${m.turn} ${m.opponent.name}`).sort()).toEqual(expected[i]!.sort());
    }
  }, 180_000);
});
