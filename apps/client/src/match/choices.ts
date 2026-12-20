/**
 * What the person picks before a match: map, day or night, squad and deck. Plain data and pure
 * helpers, so every screen that edits them and every test share one set of rules.
 */
import { CARD_IDS, CLASS_IDS, GENERATED_PREFIX, isGenerated, MAP_POOL, RULES, validateDeck, validateSquad } from '@coreheist/rules';
import type { CardId, ClassId } from '@coreheist/rules';
import { randomDeck, randomSquad, Random } from '@coreheist/sim';
import type { SessionConfig } from './session.ts';

export interface Choices {
  readonly map: string;
  /** The Night modifier: sight −1, an attacker is seen until its next turn. */
  readonly night: boolean;
  readonly squad: readonly ClassId[];
  readonly deck: readonly CardId[];
}

/** The hand-made maps, by name. Generated maps come from the vetted pool. */
export const MAPS = ['alpha', 'bravo'] as const;

/** A generated map from the vetted pool, different from `not` when the pool allows it. */
export function newMap(rng: Random, not?: string): string {
  const pool = MAP_POOL.filter((m) => m !== not);
  return pool.length ? rng.pick(pool) : 'alpha';
}

/** How a map is named on screen. */
export function mapName(map: string): string {
  if (isGenerated(map)) return `Map #${map.slice(GENERATED_PREFIX.length)}`;
  return map.charAt(0).toUpperCase() + map.slice(1);
}

export function randomChoices(rng: Random): Choices {
  return { map: rng.next() < 0.5 ? newMap(rng) : rng.pick([...MAPS]), night: rng.next() < 0.25, squad: randomSquad(rng), deck: sortDeck(randomDeck(rng)) };
}

export function toConfig(c: Choices, rng: Random): SessionConfig {
  return {
    seed: rng.int(2 ** 31),
    map: c.map,
    modifier: c.night ? 'night' : 'none',
    human: { squad: [...c.squad], deck: [...c.deck] },
    bot: { squad: randomSquad(rng), deck: randomDeck(rng) },
  };
}

/** Why the choices cannot start a match, or null. */
export function problem(c: Choices): string | null {
  try {
    validateSquad([...c.squad]);
    validateDeck([...c.deck]);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/** How many copies of `card` the deck holds. */
export function copies(deck: readonly CardId[], card: CardId): number {
  return deck.filter((c) => c === card).length;
}

/** Whether one more copy of `card` fits in the deck. */
export function canAdd(deck: readonly CardId[], card: CardId): boolean {
  return deck.length < RULES.deckSize && copies(deck, card) < RULES.maxCopies;
}

/** The deck with one more `card`, kept in catalog order so equal cards sit together; unchanged if it does not fit. */
export function addCard(deck: readonly CardId[], card: CardId): CardId[] {
  if (!canAdd(deck, card)) return [...deck];
  return sortDeck([...deck, card]);
}

/** The deck without the card at `index`. */
export function removeAt(deck: readonly CardId[], index: number): CardId[] {
  return deck.filter((_, i) => i !== index);
}

export function sortDeck(deck: readonly CardId[]): CardId[] {
  return [...deck].sort((a, b) => CARD_IDS.indexOf(a) - CARD_IDS.indexOf(b));
}

/** Whether `cls` may take the squad place `slot` (at most `maxSameClass` of a class). */
export function canPlace(squad: readonly ClassId[], slot: number, cls: ClassId): boolean {
  return squad.filter((c, i) => i !== slot && c === cls).length < RULES.maxSameClass;
}

export function placeClass(squad: readonly ClassId[], slot: number, cls: ClassId): ClassId[] {
  if (!canPlace(squad, slot, cls)) return [...squad];
  return squad.map((c, i) => (i === slot ? cls : c));
}

/**
 * Reads saved choices back. Anything that is not a valid set of choices (an old format, a card or map
 * that no longer exists) gives null, so the caller falls back to random ones.
 */
export function parseChoices(raw: unknown): Choices | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const { map, night, squad, deck } = r;
  if (typeof map !== 'string' || typeof night !== 'boolean' || !Array.isArray(squad) || !Array.isArray(deck)) return null;
  const knownMap = (MAPS as readonly string[]).includes(map) || MAP_POOL.includes(map);
  if (!knownMap) return null;
  if (!squad.every((c): c is ClassId => (CLASS_IDS as readonly unknown[]).includes(c))) return null;
  if (!deck.every((c): c is CardId => (CARD_IDS as readonly unknown[]).includes(c))) return null;
  const c: Choices = { map, night, squad, deck: sortDeck(deck) };
  return problem(c) === null ? c : null;
}
