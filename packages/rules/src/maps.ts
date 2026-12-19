/**
 * Maps that passed the simulation gate (rules v0.1, variant B, strong bot on both sides, 2000 matches each):
 * fewer than 20% draws and the starting side winning 45-55%, and three disjoint routes to the
 * enemy pedestal once the pedestal sits 6 tiles from the edge (Phase 0 maps m3 and m4).
 *
 * Legend: `.` open, `~` slow, `#` wall, `^` high ground, `T` terminal, `A`/`B` base tiles of side 0/1,
 * `a`/`b` pedestal of side 0/1. High ground and terminals sit on the flanks (change high-ground-and-terminals).
 */
export const MAPS: Readonly<Record<string, readonly string[]>> = {
  alpha: [
    '#~.......^#~.....',
    '#....T^...^T..~##',
    '#.#..~....##^...~',
    '#.#.##....#~...~.',
    '.A..#....~##...B.',
    '.A..~.a...b.~..B.',
    '.A...##~....#..B.',
    '.~...~#....##.#.#',
    '~...^##....~..#.#',
    '##~..T^...^T....#',
    '.....~#^.......~#',
  ],
  bravo: [
    '.#...#.^~.......#',
    '.#.#.T^#.#^T#~..#',
    '.#.~.....~#.^....',
    '.#.....~.....~...',
    '.A..#...#...~..B.',
    '.A..#~a...b~#..B.',
    '.A..~...#...#..B.',
    '...~.....~.....#.',
    '....^.#~.....~.#.',
    '#..~#T^#.#^T.#.#.',
    '#.......~^.#...#.',
  ],
};

/**
 * Generated maps that passed the simulation filter (docs/simulation/2026-12-19-generated-maps.md):
 * strong bot vs strong bot, 800 matches each, captures >= 45%, draws < 20%, starting side 45-55%,
 * every class 44-56%. Play them by name.
 */
export const MAP_POOL: readonly string[] = [
  'gen-23', 'gen-26', 'gen-39', 'gen-40', 'gen-42', 'gen-47', 'gen-54', 'gen-59', 'gen-65',
  'gen-83', 'gen-85', 'gen-87', 'gen-95', 'gen-96', 'gen-99', 'gen-111', 'gen-116', 'gen-127',
  'gen-128', 'gen-141', 'gen-145', 'gen-150', 'gen-179', 'gen-199', 'gen-205', 'gen-209', 'gen-214',
  'gen-216', 'gen-220', 'gen-229', 'gen-230', 'gen-240', 'gen-253', 'gen-271', 'gen-273', 'gen-277',
  'gen-285', 'gen-288', 'gen-295', 'gen-297', 'gen-298', 'gen-301',
];

/** True for a map of the catalog (an own key: never `toString` and the like). */
export function isCatalogMap(name: string): boolean {
  return Object.hasOwn(MAPS, name);
}
