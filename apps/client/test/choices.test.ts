import { describe, expect, it } from 'vitest';
import { MAP_POOL, RULES } from '@coreheist/rules';
import { Random } from '@coreheist/sim';
import { addCard, canAdd, canPlace, mapName, newMap, parseChoices, placeClass, problem, randomChoices, removeAt, sortDeck } from '../src/match/choices.ts';

const choices = { map: 'alpha', night: false, squad: ['runner', 'scout', 'guard'], deck: ['sprint', 'sprint', 'scan', 'smoke', 'aim', 'shield', 'hook', 'mine'] } as const;

describe('choices', () => {
  it('random choices can always start a match', () => {
    const rng = new Random(7);
    for (let i = 0; i < 50; i++) expect(problem(randomChoices(rng))).toBeNull();
  });

  it('random choices are saved as they are read back (deck in catalog order)', () => {
    const c = randomChoices(new Random(11));
    expect(c.deck).toEqual(sortDeck(c.deck));
    expect(parseChoices(JSON.parse(JSON.stringify(c)))).toEqual(c);
  });

  it('a deck takes at most two copies and at most eight cards, kept in catalog order', () => {
    expect(canAdd(choices.deck, 'sprint')).toBe(false);
    expect(addCard(choices.deck, 'aim')).toEqual(choices.deck);
    const seven = removeAt(choices.deck, 0);
    expect(seven).toHaveLength(RULES.deckSize - 1);
    expect(canAdd(seven, 'sprint')).toBe(true);
    expect(addCard(seven, 'medkit')).toContain('medkit');
    expect(addCard(['aim'], 'sprint')).toEqual(['sprint', 'aim']);
  });

  it('a squad takes at most two of a class', () => {
    const squad = ['runner', 'runner', 'guard'] as const;
    expect(canPlace(squad, 2, 'runner')).toBe(false);
    expect(canPlace(squad, 0, 'runner')).toBe(true);
    expect(placeClass(squad, 2, 'runner')).toEqual(squad);
    expect(placeClass(squad, 2, 'scout')).toEqual(['runner', 'runner', 'scout']);
  });

  it('saved choices are read back only when still valid', () => {
    expect(parseChoices(JSON.parse(JSON.stringify(choices)))).toEqual({ ...choices, deck: ['sprint', 'sprint', 'scan', 'smoke', 'aim', 'shield', 'mine', 'hook'] });
    expect(parseChoices({ ...choices, map: 'gone' })).toBeNull();
    expect(parseChoices({ ...choices, deck: [...choices.deck.slice(1), 'laser'] })).toBeNull();
    expect(parseChoices({ ...choices, squad: ['runner', 'runner', 'runner'] })).toBeNull();
    expect(parseChoices({ ...choices, deck: choices.deck.slice(1) })).toBeNull();
    expect(parseChoices('nonsense')).toBeNull();
    expect(parseChoices(undefined)).toBeNull();
  });

  it('a new generated map differs from the current one and comes from the pool', () => {
    const rng = new Random(3);
    for (let i = 0; i < 20; i++) {
      const m = newMap(rng, 'gen-209');
      expect(m).not.toBe('gen-209');
      expect(MAP_POOL).toContain(m);
    }
  });

  it('maps have names for people', () => {
    expect(mapName('alpha')).toBe('Alpha');
    expect(mapName('gen-209')).toBe('Map #209');
  });
});
