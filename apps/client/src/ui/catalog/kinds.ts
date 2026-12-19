import type { ColourToken } from '../tokens.ts';
import type { IconName } from '../icons.ts';

/** What a card is for, in one word. Each kind has a colour and an icon. */
export type CardKind = 'move' | 'core' | 'squad' | 'sight' | 'trick' | 'cover' | 'attack' | 'defend' | 'trap' | 'pull';

export interface KindLook {
  readonly colour: ColourToken;
  readonly icon: IconName;
}

export const KINDS: Readonly<Record<CardKind, KindLook>> = {
  move: { colour: 'kindMove', icon: 'move' },
  core: { colour: 'kindCore', icon: 'core' },
  squad: { colour: 'kindSquad', icon: 'squad' },
  sight: { colour: 'kindSight', icon: 'sight' },
  trick: { colour: 'kindTrick', icon: 'trick' },
  cover: { colour: 'kindCover', icon: 'cover' },
  attack: { colour: 'kindAttack', icon: 'attack' },
  defend: { colour: 'kindDefend', icon: 'defend' },
  trap: { colour: 'kindTrap', icon: 'trap' },
  pull: { colour: 'kindPull', icon: 'pull' },
};

/** The CSS custom property of a colour token, e.g. `var(--colour-kind-move)`. */
export function cssColour(token: ColourToken): string {
  return `var(--colour-${token.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)})`;
}
