import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { COMMON_PASSWORDS } from './common-passwords.ts';

export const MIN_PASSWORD = 12;
export const MAX_PASSWORD = 128;

export type PasswordProblem = 'password_short' | 'password_long' | 'password_common';

/** Words too obvious to carry a password, whatever digits and signs surround them. */
const OBVIOUS = new Set(['password', 'passwort', 'passw0rd', 'qwerty', 'qwertyuiop', 'iloveyou', 'letmein', 'welcome', 'admin', 'coreheist', 'heist']);

/** The same text must give the same password on every device: composed and decomposed accents differ. */
function normal(password: string): string {
  return password.normalize('NFC');
}

/** One short piece over and over (`abcabcabcabc`), or characters in a row (`abcdefghijkl`, `987654321098`). */
function isPattern(chars: readonly string[]): boolean {
  for (let size = 1; size <= chars.length / 2; size++) {
    if (chars.every((c, i) => c === chars[i % size])) return true;
  }
  const codes = chars.map((c) => c.codePointAt(0) ?? 0);
  const steps = codes.slice(1).map((c, i) => c - (codes[i] ?? 0));
  return [1, -1].some((dir) => steps.every((d) => d === dir || d === -9 * dir));
}

/** Why a new password is refused, or null. No rule asks for a kind of character. */
export function passwordProblem(password: string): PasswordProblem | null {
  const chars = [...normal(password)];
  if (chars.length < MIN_PASSWORD) return 'password_short';
  if (chars.length > MAX_PASSWORD) return 'password_long';
  const lower = chars.join('').toLowerCase();
  const word = lower.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
  if (COMMON_PASSWORDS.has(lower) || OBVIOUS.has(word) || isPattern([...lower])) return 'password_common';
  return null;
}

interface Cost {
  readonly N: number;
  readonly r: number;
  readonly p: number;
}

/** One of the settings OWASP lists for scrypt: 32 MiB of memory per hash. */
const COST: Cost = { N: 2 ** 15, r: 8, p: 3 };
const KEY_BYTES = 32;

/** Too many passwords are being checked already: ask again in a moment. */
export class BusyError extends Error {}

/**
 * Hashes and checks passwords with scrypt, off the main thread. A hash is expensive on purpose, so few
 * run at once and few more may wait: a flood of sign-ins must not take the memory or the processor
 * from running matches.
 */
export class PasswordHasher {
  readonly #running: number;
  readonly #waiting: number;
  readonly #cost: Cost;
  #active = 0;
  readonly #queue: (() => void)[] = [];

  constructor(opts: { running?: number; waiting?: number; cost?: Cost } = {}) {
    this.#running = opts.running ?? 2;
    this.#waiting = opts.waiting ?? 20;
    this.#cost = opts.cost ?? COST;
  }

  /** `scrypt$N$r$p$salt$key`: the cost travels with the hash, so it can be raised later. */
  async hash(password: string): Promise<string> {
    const salt = randomBytes(16);
    const { N, r, p } = this.#cost;
    const key = await this.#derive(password, salt, this.#cost);
    return ['scrypt', N, r, p, salt.toString('base64'), key.toString('base64')].join('$');
  }

  async matches(password: string, stored: string): Promise<boolean> {
    const [kind, N, r, p, salt, key] = stored.split('$');
    if (kind !== 'scrypt' || !salt || !key) throw new Error('unknown password hash');
    const want = Buffer.from(key, 'base64');
    const got = await this.#derive(password, Buffer.from(salt, 'base64'), { N: Number(N), r: Number(r), p: Number(p) });
    return timingSafeEqual(got, want);
  }

  /** The stored hash was made with an older cost. */
  outdated(stored: string): boolean {
    const { N, r, p } = this.#cost;
    return !stored.startsWith(`scrypt$${N}$${r}$${p}$`);
  }

  /** A hash no password matches: checking it costs the same as checking a real one. */
  impossible(): string {
    const { N, r, p } = this.#cost;
    return ['scrypt', N, r, p, randomBytes(16).toString('base64'), randomBytes(KEY_BYTES).toString('base64')].join('$');
  }

  async #derive(password: string, salt: Buffer, cost: Cost): Promise<Buffer> {
    if (this.#active >= this.#running) {
      if (this.#queue.length >= this.#waiting) throw new BusyError();
      // The one that finishes hands its place over, so the count stays as it is.
      await new Promise<void>((go) => this.#queue.push(go));
    } else this.#active++;
    try {
      return await new Promise<Buffer>((done, fail) => {
        scrypt(normal(password), salt, KEY_BYTES, { ...cost, maxmem: 256 * cost.r * (cost.N + cost.p) }, (e, key) => (e ? fail(e) : done(key)));
      });
    } finally {
      const next = this.#queue.shift();
      if (next) next();
      else this.#active--;
    }
  }
}
