import { MAPS, parseBoard } from '@coreheist/rules';
import type { GameEvent } from '@coreheist/rules';
import { describe, expect, it } from 'vitest';
import { STEP_MS, timeline, WALK_MIN_MS } from '../src/board/moments.ts';
import { act, ACTION_MS, idle, IMPACT, run, vault } from '../src/board/poses.ts';
import type { Action, Pose } from '../src/board/poses.ts';
import { LEVELS, Quality } from '../src/board/quality.ts';
import { bakeLight, DENSITY, lampSpots, margin, openness, reaches } from '../src/board/vault/lightmap.ts';

const board = parseBoard(MAPS['alpha'] as readonly string[]);

describe('moments', () => {
  it('waits for the walk before the blow, and shows the takedown when the blow lands', () => {
    const events: GameEvent[] = [
      { type: 'moved', unit: 'a', path: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }] },
      { type: 'attacked', unit: 'a', target: 'b', damage: 2, surprise: true },
      { type: 'downed', unit: 'b', at: { x: 4, y: 0 } },
      { type: 'coreDropped', owner: 0, at: { x: 4, y: 0 } },
    ];
    const { moments, ms } = timeline(events);
    const at = (what: string): number => moments.find((m) => m.do === what)?.at ?? -1;
    expect(at('strike')).toBe(3 * STEP_MS);
    expect(at('hurt')).toBe(3 * STEP_MS + Math.round(ACTION_MS.strike * IMPACT));
    expect(at('down')).toBe(at('hurt'));
    expect(at('core')).toBe(at('hurt'));
    expect(ms).toBeLessThan(1000);
  });

  it('shows nothing for events without a picture', () => {
    expect(timeline([{ type: 'turnStarted', side: 0, turn: 1 }, { type: 'drew', side: 1 }, { type: 'turnEnded', side: 0 }])).toEqual({ moments: [], ms: 0 });
  });

  it('gives a one-tile walk enough time to be seen', () => {
    expect(timeline([{ type: 'moved', unit: 'a', path: [{ x: 1, y: 0 }] }]).ms).toBe(WALK_MIN_MS);
  });
});

describe('poses', () => {
  const finite = (p: Pose): boolean => [p.sink, p.push, p.lift, ...Object.values(p.turns).flat()].every(Number.isFinite);
  const actions = Object.keys(ACTION_MS) as Action[];

  it('are finite at any time', () => {
    for (const k of [0, 0.1, 0.42, 0.7, 1]) {
      for (const a of actions) expect(finite(act(a, k))).toBe(true);
      expect(finite(run(k * 5)) && finite(vault(k)) && finite(idle(k * 9999, 0.3))).toBe(true);
    }
  });

  it('reach furthest forward when a blow lands', () => {
    for (const a of ['strike', 'shove'] as const) {
      const reach = [0, 0.2, IMPACT, 0.8, 1].map((k) => act(a, k).push);
      expect(Math.max(...reach)).toBe(reach[2]);
    }
  });

  it('leave a fallen figure on its back', () => {
    expect(act('fall', 1).turns.root?.[0]).toBeLessThan(-1.3);
  });
});

describe('painted light', () => {
  const lamp = { x: 3, y: 6, h: 0.9, reach: 5, rgb: [1, 1, 1] as const };

  it('is stopped by walls', () => {
    // In alpha row 6, tile (5, 6) and (6, 6) are walls.
    expect(reaches(board, lamp, 4, 6)).toBe(1);
    expect(reaches(board, lamp, 7, 6)).toBe(0);
  });

  it('darkens the ground at the foot of a wall', () => {
    expect(openness(board, 4.45, 6)).toBeLessThan(openness(board, 3, 6));
  });

  it('fills the map and leaves the rest dark', () => {
    const { size, data } = bakeLight(board, [lamp]);
    const red = (x: number, y: number): number => data[(Math.floor((margin(board.height) + y + 0.5) * DENSITY) * size + Math.floor((margin(board.width) + x + 0.5) * DENSITY)) * 4] as number;
    expect(red(3, 6)).toBeGreaterThan(0.9);
    expect(red(12, 6)).toBe(0);
    expect(data.length).toBe(size * size * 4);
  });

  it('hangs lamps over ground that can be walked, apart from each other', () => {
    const spots = lampSpots(board);
    expect(spots.length).toBeGreaterThan(5);
    for (const p of spots) expect(['open', 'slow']).toContain(board.tiles[p.y * board.width + p.x]);
  });
});

describe('quality', () => {
  const run60 = (q: Quality, ms: number, frames: number): void => { for (let i = 0; i < frames; i++) q.frame(ms); };

  it('stays at the top on a fast device', () => {
    const q = new Quality();
    run60(q, 16.7, 2000);
    expect(q.level).toBe(LEVELS[0]);
  });

  it('steps down on a slow one, and stops at the lowest level', () => {
    const q = new Quality();
    run60(q, 30, 60);
    expect(q.level).toBe(LEVELS[1]);
    run60(q, 40, 1000);
    expect(q.level).toBe(LEVELS.at(-1));
  });

  it('ignores a page that was hidden', () => {
    const q = new Quality();
    run60(q, 5000, 500);
    expect(q.level).toBe(LEVELS[0]);
  });
});
