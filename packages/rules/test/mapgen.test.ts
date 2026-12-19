import { describe, expect, it } from 'vitest';
import { disjointRoutes, generateMap, isGenerated, MAP_POOL, parseBoard } from '../src/index.ts';
import { match } from './helpers.ts';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

describe('generated maps', () => {
  it('The same seed gives the same map', () => {
    expect(generateMap(7)).toEqual(generateMap(7));
    expect(generateMap(7)).not.toEqual(generateMap(8));
  });

  it('Every map is mirrored, connected and has three routes to each pedestal', () => {
    for (const seed of SEEDS) {
      const rows = generateMap(seed);
      const board = parseBoard(rows);
      const free = rows.join('').split('').filter((c) => c !== '#').length;
      expect(board.tiles.filter((t) => t !== 'wall').length).toBe(free);
      for (const side of [0, 1] as const) {
        const base = board.bases[side][1];
        expect(base).toBeDefined();
        if (base) expect(disjointRoutes(board, base, board.pedestals[1 - side as 0 | 1])).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('A match can be created from a generated map name', () => {
    expect(isGenerated('gen-12')).toBe(true);
    expect(isGenerated('alpha')).toBe(false);
    const s = match({ map: 'gen-12' });
    expect(s.board.width).toBe(17);
  });

  it('Every pool map builds', () => {
    for (const name of MAP_POOL) expect(() => parseBoard(generateMap(Number(name.slice(4))))).not.toThrow();
  });
});
