/**
 * Design tokens: the one source for every look decision (docs/architecture/client.md).
 *
 * The interface reads them as CSS custom properties (`tokensCss()`, built into `virtual:tokens.css`
 * by the Vite config). The 3D board reads the colours as numbers (`colour()`). No other file defines
 * a colour, font, size or duration.
 */

export const TOKENS = {
  colour: {
    // Teams
    own: '#3f9bff',
    ownLight: '#9fd0ff',
    enemy: '#ff7038',
    // States and marks on the board
    move: '#3dffa0',
    leap: '#ffa23d',
    attack: '#ff3355',
    pass: '#ffe066',
    target: '#b48cff',
    goal: '#ffe066',
    flash: '#fff1a8',
    mine: '#ff2d55',
    screen: '#39e6ff',
    lamp: '#ffd6a0',
    // Card kinds
    kindMove: '#3f9bff',
    kindCore: '#ffd24a',
    kindSquad: '#3dffa0',
    kindSight: '#39e6ff',
    kindTrick: '#b48cff',
    kindCover: '#9aa7b8',
    kindAttack: '#ff3d5e',
    kindDefend: '#3dffa0',
    kindTrap: '#ffb020',
    kindPull: '#ff7ad9',
    // Surfaces and text
    background: '#07080b',
    night: '#020306',
    surface: 'rgba(12, 15, 21, 0.88)',
    surfaceRaised: 'rgba(18, 22, 30, 0.94)',
    edge: 'rgba(150, 180, 220, 0.22)',
    text: '#e9eef5',
    textDim: '#8b95a5',
    textFaint: '#4b5466',
    ok: '#3dffa0',
    warn: '#ffd24a',
    danger: '#ff3d5e',
  },
  font: {
    display: "'Chakra Petch', system-ui, sans-serif",
    text: "'Inter', system-ui, -apple-system, sans-serif",
  },
  /** Type sizes in px. */
  size: { caption: 11.5, small: 12, body: 14, title: 18, heading: 22, hero: 38 },
  /** The spacing scale in px (a 4 px grid). */
  space: { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32 },
  /** Corner cuts of the chamfered panels, in px. */
  cut: { small: 6, medium: 10, large: 14 },
  /** The smallest thing a thumb may have to hit, in px. */
  touch: 44,
  /** Durations in ms. */
  motion: { fast: 120, base: 200, slow: 360 },
  ease: { out: 'cubic-bezier(0.2, 0.8, 0.2, 1)', inOut: 'cubic-bezier(0.6, 0, 0.4, 1)' },
  /**
   * A wide screen (a computer): from `from` px the screens become a panel of `panel` px on the left,
   * `edge` px from the side, and the board is framed in the rest. CSS media queries repeat `from`.
   */
  wide: { from: 900, panel: 440, edge: 32 },
  /** Stacking order of the screen's layers. */
  layer: { board: 0, hud: 10, sheet: 20, toast: 30, modal: 40 },
} as const;

export type ColourToken = keyof typeof TOKENS.colour;

/** A colour token as a number, for three.js. Only opaque `#rrggbb` colours can be read this way. */
export function colour(name: ColourToken): number {
  const value: string = TOKENS.colour[name];
  if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`Colour token ${name} is not an opaque hex colour.`);
  return Number.parseInt(value.slice(1), 16);
}

const kebab = (s: string): string => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** The tokens as CSS custom properties on `:root`, e.g. `--colour-own`, `--space-2`, `--motion-base`. */
export function tokensCss(): string {
  const lines: string[] = [];
  const add = (group: string, values: Readonly<Record<string, string | number>>, unit = ''): void => {
    for (const [k, v] of Object.entries(values)) lines.push(`  --${group}-${kebab(k)}: ${typeof v === 'number' ? `${v}${unit}` : v};`);
  };
  add('colour', TOKENS.colour);
  add('font', TOKENS.font);
  add('size', TOKENS.size, 'px');
  add('space', TOKENS.space, 'px');
  add('cut', TOKENS.cut, 'px');
  lines.push(`  --touch: ${TOKENS.touch}px;`);
  add('motion', TOKENS.motion, 'ms');
  add('ease', TOKENS.ease);
  add('layer', TOKENS.layer);
  add('wide', TOKENS.wide, 'px');
  return `:root {\n${lines.join('\n')}\n}\n`;
}
