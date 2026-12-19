import { describe, expect, it } from 'vitest';
import { CARD_IDS, CLASS_IDS } from '@coreheist/rules';
import { CARDS } from '../../src/ui/catalog/cards.ts';
import { CLASS_LOOKS } from '../../src/ui/catalog/classes.ts';
import { KINDS } from '../../src/ui/catalog/kinds.ts';
import { ICONS } from '../../src/ui/icons.ts';
import { TOKENS } from '../../src/ui/tokens.ts';

describe('catalogs', () => {
  it('give every card of the rules a kind and a picture', () => {
    expect(Object.keys(CARDS).sort()).toEqual([...CARD_IDS].sort());
    for (const id of CARD_IDS) {
      expect(KINDS[CARDS[id].kind], id).toBeDefined();
      expect(ICONS[CARDS[id].icon], id).toBeDefined();
    }
  });

  it('give every class of the rules an icon', () => {
    expect(Object.keys(CLASS_LOOKS).sort()).toEqual([...CLASS_IDS].sort());
    for (const id of CLASS_IDS) expect(ICONS[CLASS_LOOKS[id].icon], id).toBeDefined();
  });

  it('give every kind a colour token and an icon', () => {
    for (const [kind, look] of Object.entries(KINDS)) {
      expect(TOKENS.colour[look.colour], kind).toMatch(/^#/);
      expect(ICONS[look.icon], kind).toBeDefined();
    }
  });
});
