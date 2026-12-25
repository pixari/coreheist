import { createHash, randomBytes } from 'node:crypto';
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { formatLoginId } from './ids.ts';
import type { Account, AccountStore } from './store.ts';

/** A browser waits at most this long for the player's finger, face or PIN; its challenge dies with it. */
const CHALLENGE_MS = 5 * 60 * 1000;
/** Challenges kept at once. Past it the oldest goes: a flood costs a retry, never memory. */
const MAX_CHALLENGES = 10_000;
export const MAX_PASSKEYS = 10;
/** Ed25519, ES256, RS256: what phones, computers and security keys make today. */
const ALGORITHMS = [-8, -7, -257];

/** Where a request comes from: a passkey works only on the site that made it. */
export interface Site {
  /** `https://coreheist.com` */
  readonly origin: string;
  /** `coreheist.com` */
  readonly host: string;
}

/** What a challenge was given for: it is worth nothing for anything else, or for another account. */
type Purpose = 'signIn' | `add:${number}` | `confirm:${number}`;

/**
 * Passkeys: a key pair kept by the player's device behind a finger, a face or a PIN. We keep the public
 * half, which signs nobody in. Challenges live in memory, for one use: a restart costs one more try.
 */
export class Passkeys {
  readonly #store: AccountStore;
  readonly #now: () => number;
  readonly #challenges = new Map<string, { readonly purpose: Purpose; readonly until: number }>();

  constructor(store: AccountStore, now: () => number) {
    this.#store = store;
    this.#now = now;
  }

  /** What the browser needs to make a passkey. The caller has already made sure it is the owner asking. */
  async addOptions(account: Account, site: Site): Promise<unknown> {
    return generateRegistrationOptions({
      rpName: 'CoreHeist',
      rpID: site.host,
      // Shown by the device when choosing a passkey. The ID is the owner's anyway, and helps find it again.
      userName: formatLoginId(account.loginId),
      userDisplayName: `CoreHeist ${formatLoginId(account.loginId)}`,
      userID: new Uint8Array(createHash('sha256').update(`coreheist passkey ${account.loginId}`).digest()),
      challenge: this.#challenge(`add:${account.key}`),
      timeout: CHALLENGE_MS,
      attestationType: 'none',
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      excludeCredentials: this.#store.passkeys(account.key).map(({ id }) => ({ id })),
      supportedAlgorithmIDs: ALGORITHMS,
    });
  }

  /** Keeps the passkey the browser made; false if it is not one we asked for. */
  async add(account: Account, response: unknown, site: Site): Promise<boolean> {
    try {
      const { verified, registrationInfo } = await verifyRegistrationResponse({
        response: response as RegistrationResponseJSON,
        expectedChallenge: (c) => this.#spend(c, `add:${account.key}`),
        expectedOrigin: site.origin,
        expectedRPID: site.host,
        requireUserVerification: true,
        supportedAlgorithmIDs: ALGORITHMS,
      });
      if (!verified) return false;
      const { id, publicKey, counter } = registrationInfo.credential;
      return this.#store.addPasskey({ id, account: account.key, publicKey, counter, createdAt: this.#now() }, MAX_PASSKEYS);
    } catch {
      return false;
    }
  }

  /** What the browser needs to use a passkey: any of this site to sign in, one of the account's to confirm. */
  async useOptions(account: Account | null, site: Site): Promise<unknown> {
    return generateAuthenticationOptions({
      rpID: site.host,
      challenge: this.#challenge(account ? `confirm:${account.key}` : 'signIn'),
      timeout: CHALLENGE_MS,
      userVerification: 'required',
      ...(account ? { allowCredentials: this.#store.passkeys(account.key).map(({ id }) => ({ id })) } : {}),
    });
  }

  /** The account whose passkey answered, or null. With `account`, only that one's passkeys will do. */
  async owner(response: unknown, site: Site, account: Account | null): Promise<Account | null> {
    const id = (response as { id?: unknown } | null)?.id;
    const found = typeof id === 'string' ? this.#store.passkey(id) : null;
    if (!found || (account && found.account.key !== account.key)) return null;
    try {
      const { verified, authenticationInfo } = await verifyAuthenticationResponse({
        response: response as AuthenticationResponseJSON,
        expectedChallenge: (c) => this.#spend(c, account ? `confirm:${account.key}` : 'signIn'),
        expectedOrigin: site.origin,
        expectedRPID: site.host,
        credential: { id: found.id, publicKey: new Uint8Array(found.publicKey), counter: found.counter },
        requireUserVerification: true,
      });
      if (!verified) return null;
      this.#store.usedPasskey(found.id, authenticationInfo.newCounter);
      return found.account;
    } catch {
      return null;
    }
  }

  #challenge(purpose: Purpose): Uint8Array<ArrayBuffer> {
    const now = this.#now();
    // Oldest first, and all live equally long: stop at the first that is still good.
    for (const [c, { until }] of this.#challenges) {
      if (until > now && this.#challenges.size < MAX_CHALLENGES) break;
      this.#challenges.delete(c);
    }
    const bytes = new Uint8Array(randomBytes(32));
    this.#challenges.set(Buffer.from(bytes).toString('base64url'), { purpose, until: now + CHALLENGE_MS });
    return bytes;
  }

  /** Whether this challenge was given for this, a moment ago and never used. */
  #spend(challenge: string, purpose: Purpose): boolean {
    const c = this.#challenges.get(challenge);
    if (!c || c.purpose !== purpose) return false;
    this.#challenges.delete(challenge);
    return c.until > this.#now();
  }
}
