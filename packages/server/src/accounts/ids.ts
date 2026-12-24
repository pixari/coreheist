import { randomInt } from 'node:crypto';

/** Crockford's base 32: digits and capitals without the look-alikes I, L, O and U. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 12;

/** A new account ID: 60 random bits, so it cannot be guessed and does not reveal how many exist. */
export function newLoginId(): string {
  return Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}

/** As the player sees it: `7K4M-Q2XP-9T3D`. */
export function formatLoginId(id: string): string {
  return (id.match(/.{1,4}/g) ?? []).join('-');
}

/** What a person typed, as stored: any case, dashes or spaces, O for 0, I or L for 1. Null if it is no ID. */
export function parseLoginId(typed: unknown): string | null {
  if (typeof typed !== 'string' || typed.length > 64) return null;
  const id = typed.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return id.length === LENGTH && [...id].every((c) => ALPHABET.includes(c)) ? id : null;
}
