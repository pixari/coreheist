import type { CardId } from '@coreheist/rules';
import type { IconName } from '../icons.ts';
import { KINDS } from './kinds.ts';
import type { CardKind } from './kinds.ts';

export interface CardLook {
  readonly kind: CardKind;
  /** The card's picture; the kind's icon unless the card has its own. */
  readonly icon: IconName;
}

const look = (kind: CardKind, icon: IconName = KINDS[kind].icon): CardLook => ({ kind, icon });

/** How each card looks. Typed over every `CardId`, so a new card without a look does not compile. */
export const CARDS: Readonly<Record<CardId, CardLook>> = {
  sprint: look('move'),
  throw: look('core'),
  quickReturn: look('squad'),
  scan: look('sight', 'scan'),
  decoy: look('trick'),
  silence: look('trick', 'hidden'),
  smoke: look('sight'),
  barricade: look('cover'),
  aim: look('attack'),
  assault: look('attack', 'fight'),
  shield: look('defend', 'guard'),
  medkit: look('defend'),
  mine: look('trap'),
  hook: look('pull'),
  swap: look('move', 'swap'),
};
