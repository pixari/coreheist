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
