import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { callsign, CALLSIGN_COUNT, isCallsign } from '@coreheist/rules';
import { clientAddress, limitKey, RateLimiter } from '../limits.ts';
import { formatLoginId, newLoginId, parseLoginId } from './ids.ts';
import { BusyError, PasswordHasher, passwordProblem } from './passwords.ts';
import { sameOrigin } from './history.ts';
import type { AccountCounts } from '../stats.ts';
import type { Counts, HistoryEntry, MatchAccounts, PlayedMatch, RatingMove, SeatAccount, SeatHeaders } from './history.ts';
import { MAX_PASSKEYS, Passkeys } from './passkeys.ts';
import type { Site } from './passkeys.ts';
import { AccountStore } from './store.ts';
import type { Account, HistoryCursor } from './store.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A sign-in lasts this long after its last use. */
export const SESSION_DAYS = 90;
/** Passwords, IDs and what a device says about a passkey: nothing sent here comes near this. */
const MAX_BODY_BYTES = 16 * 1024;
/** Matches in one page of the history. */
export const HISTORY_PAGE = 20;

export interface AccountsOptions {
  /** Where the database and its copies live. */
  readonly dir: string;
  /** Behind the production proxy: the address comes from `x-forwarded-for` and the cookie needs HTTPS. */
  readonly behindProxy?: boolean;
  readonly now?: () => number;
  readonly hasher?: PasswordHasher;
  readonly limits?: Partial<AccountLimits>;
}

export interface AccountLimits {
  /** New accounts, per address: 5 at once, then one every 10 minutes. */
  readonly create: RateLimiter;
  /** Sign-ins, per address: 10 at once, then one every 30 seconds. */
  readonly signIn: RateLimiter;
  /** Wrong passwords, per ID: 10 at once, then one every 5 minutes. */
  readonly wrong: RateLimiter;
  /** Challenges for passkeys, per address: 20 at once, then one every 10 seconds. */
  readonly challenge: RateLimiter;
}

/** An answer to an HTTP request; the caller adds the headers every response carries. */
export interface Reply {
  readonly status: number;
  readonly body: unknown;
  readonly headers?: Readonly<Record<string, string>>;
}

interface SignedIn {
  readonly account: Account;
  readonly tokenHash: Buffer;
}

/** Ends a request with an error the client can put into words. */
class Refusal extends Error {
  readonly reply: Reply;
  constructor(status: number, error: string, retryAfter?: number) {
    super(error);
    this.reply = retryAfter === undefined
      ? { status, body: { error } }
      : { status, body: { error, retryAfter }, headers: { 'retry-after': String(retryAfter) } };
  }
}

/**
 * Player accounts: a random ID and a password, nothing else about the person (openspec: accounts).
 *
 * Routes, all JSON:
 * - `GET    /api/account`          `{ account }`, null when signed out
 * - `POST   /api/account`          `{ password, name? }`: creates one and signs in; the answer holds the ID. `name`
 *                                  is the call sign the player had as a guest; anything not made by the game is ignored
 * - `DELETE /api/account`          `{ password }` or `{ passkey }`: deletes it
 * - `POST   /api/account/name`     another name made by the game
 * - `POST   /api/account/password` `{ password, newPassword }` or `{ passkey, newPassword }`: ends every other session
 * - `POST   /api/account/passkeys/options` `{ password }` or `{ passkey }`: `{ options }` to make a passkey
 * - `POST   /api/account/passkeys` `{ made }`: keeps the passkey the browser made
 * - `DELETE /api/account/passkeys` `{ id }`: forgets one
 * - `POST   /api/account/confirm`  `{ options }` to answer with one of the account's passkeys, where `passkey` goes above
 * - `GET    /api/account/matches`  `{ matches, next }`: the history, newest first; `?before=<next>` for more
 * - `POST   /api/session`          `{ id, password }`: signs in
 * - `POST   /api/session/passkey`  `{ options }` to sign in with a passkey, then `POST /api/session` `{ passkey }`
 * - `DELETE /api/session`          signs out here, or everywhere with `?all=1`
 *
 * Errors: `{ error, retryAfter? }`.
 */
export class Accounts implements MatchAccounts {
  readonly #store: AccountStore;
  readonly #passkeys: Passkeys;
  readonly #hasher: PasswordHasher;
  readonly #limits: AccountLimits;
  readonly #behindProxy: boolean;
  readonly #now: () => number;
  readonly #chores: NodeJS.Timeout;

  constructor(opts: AccountsOptions) {
    this.#now = opts.now ?? Date.now;
    this.#behindProxy = opts.behindProxy ?? false;
    this.#hasher = opts.hasher ?? new PasswordHasher();
    this.#limits = {
      create: opts.limits?.create ?? new RateLimiter(5, 1 / 600, this.#now),
      signIn: opts.limits?.signIn ?? new RateLimiter(10, 1 / 30, this.#now),
      wrong: opts.limits?.wrong ?? new RateLimiter(10, 1 / 300, this.#now),
      challenge: opts.limits?.challenge ?? new RateLimiter(20, 1 / 10, this.#now),
    };
    this.#store = new AccountStore(opts.dir);
    this.#passkeys = new Passkeys(this.#store, this.#now);
    this.#chores = setInterval(() => void this.doChores(), DAY_MS / 24);
    this.#chores.unref();
    void this.doChores();
  }

  /** Drops expired sessions and writes the day's copy. Runs every hour; does nothing if it is done. */
  async doChores(): Promise<void> {
    try {
      this.#store.purgeSessions(this.#oldest());
      await this.#store.backup(this.#now());
    } catch (e) {
      console.error('accounts: the daily copy failed:', e);
    }
  }

  close(): void {
    clearInterval(this.#chores);
    this.#store.close();
  }

  /** Answers an account request; null when the path is not one of these. */
  async handle(req: IncomingMessage, url: URL): Promise<Reply | null> {
    const route = `${req.method ?? ''} ${url.pathname}`;
    try {
      switch (route) {
        case 'GET /api/account': return this.#whoAmI(req);
        case 'POST /api/account': return await this.#create(req);
        case 'DELETE /api/account': return await this.#delete(req);
        case 'POST /api/account/name': return this.#rename(req);
        case 'POST /api/account/password': return await this.#changePassword(req);
        case 'POST /api/account/passkeys/options': return await this.#passkeyOptions(req);
        case 'POST /api/account/passkeys': return await this.#addPasskey(req);
        case 'DELETE /api/account/passkeys': return await this.#removePasskey(req);
        case 'POST /api/account/confirm': return await this.#challenge(req, this.#mustBeSignedIn(req).account);
        case 'POST /api/session/passkey': return await this.#challenge(req, null);
        case 'GET /api/account/matches': return this.#history(req, url.searchParams.get('before'));
        case 'POST /api/session': return await this.#signIn(req);
        case 'DELETE /api/session': return this.#signOut(req, url.searchParams.get('all') === '1');
        default: return null;
      }
    } catch (e) {
      if (e instanceof Refusal) return e.reply;
      if (e instanceof BusyError) return new Refusal(503, 'busy', 5).reply;
      throw e;
    }
  }

  seatedBy({ origin, host, cookie }: SeatHeaders): SeatAccount | null {
    if (!sameOrigin(origin, host)) return null;
    const token = this.#tokenIn(cookie ?? '');
    const s = token ? this.#store.session(hashToken(token), this.#oldest()) : null;
    return s && { key: s.account.key, name: s.account.name, rating: { value: s.account.rating, matches: s.account.rated } };
  }

  /** Keeps a finished match for its players. A match is never lost to an error here: it is already recorded. */
  played(match: PlayedMatch): [RatingMove, RatingMove] | null {
    try {
      return this.#store.addMatch(match);
    } catch (e) {
      console.error(`accounts: match ${match.id} is missing from the history:`, e);
      return null;
    }
  }

  counts(a: SeatAccount | null, b: SeatAccount | null): Counts {
    if (!a || !b || a.key === b.key) return 'no';
    return this.#store.pairOpen(a.key, b.key, this.#now()) ? 'yes' : 'limit';
  }

  /** Totals for the owner's statistics; nothing about a single account. */
  totals(): AccountCounts {
    return this.#store.counts();
  }

  #history(req: IncomingMessage, before: string | null): Reply {
    const { account } = this.#mustBeSignedIn(req);
    const matches: HistoryEntry[] = this.#store.history(account.key, parseCursor(before), HISTORY_PAGE + 1);
    const page = matches.slice(0, HISTORY_PAGE);
    const last = page[page.length - 1];
    const next = matches.length > HISTORY_PAGE && last ? `${last.endedAt}_${last.id}` : null;
    return { status: 200, body: { matches: page, next } };
  }

  #whoAmI(req: IncomingMessage): Reply {
    const token = this.#token(req);
    if (!token) return { status: 200, body: { account: null } };
    const tokenHash = hashToken(token);
    const s = this.#store.session(tokenHash, this.#oldest());
    if (!s) return { status: 200, body: { account: null }, headers: this.#cookie(null) };
    const now = this.#now();
    if (now - s.lastSeenAt < DAY_MS) return { status: 200, body: { account: this.#shown(s.account) } };
    // Used again after a day or more: the 90 days start over, here and in the browser.
    this.#store.touchSession(tokenHash, now);
    return { status: 200, body: { account: this.#shown(s.account) }, headers: this.#cookie(token) };
  }

  async #create(req: IncomingMessage): Promise<Reply> {
    this.#checkOrigin(req);
    const { password, name } = await readBody(req);
    const good = acceptable(password);
    this.#take(this.#limits.create, this.#address(req));
    const passwordHash = await this.#hasher.hash(good);
    for (let i = 0; i < 5; i++) {
      const account = this.#store.create({ loginId: newLoginId(), passwordHash, name: isCallsign(name) ? name : newName(), createdAt: this.#now() });
      if (account) return this.#open(req, account, 201);
    }
    throw new Error('no free account ID');
  }

  async #signIn(req: IncomingMessage): Promise<Reply> {
    this.#checkOrigin(req);
    const { id, password, passkey } = await readBody(req);
    this.#take(this.#limits.signIn, this.#address(req));
    if (passkey !== undefined) {
      const owner = await this.#passkeys.owner(passkey, site(req), null);
      if (!owner) throw new Refusal(401, 'wrong_passkey');
      return this.#open(req, owner, 200);
    }
    const loginId = parseLoginId(id);
    // Something that cannot be an ID tells nothing about the ones that exist.
    if (!loginId || typeof password !== 'string') throw new Refusal(401, 'wrong_credentials');
    const found = this.#store.byLoginId(loginId);
    await this.#checkPassword(loginId, found, password);
    if (!found) throw new Refusal(401, 'wrong_credentials');
    let account = found;
    if (this.#hasher.outdated(found.passwordHash)) {
      const passwordHash = await this.#hasher.hash(password);
      this.#store.rehash(found.key, found.passwordHash, passwordHash);
      account = { ...found, passwordHash };
    }
    return this.#open(req, account, 200);
  }

  #signOut(req: IncomingMessage, everywhere: boolean): Reply {
    this.#checkOrigin(req);
    const me = this.#signedIn(req);
    if (me && everywhere) this.#store.closeSessions(me.account.key);
    else if (me) this.#store.closeSession(me.tokenHash);
    return { status: 200, body: { account: null }, headers: this.#cookie(null) };
  }

  #rename(req: IncomingMessage): Reply {
    this.#checkOrigin(req);
    const { account } = this.#mustBeSignedIn(req);
    let name = newName();
    while (name === account.name) name = newName();
    this.#store.rename(account.key, name);
    return { status: 200, body: { account: this.#shown({ ...account, name }) } };
  }

  async #changePassword(req: IncomingMessage): Promise<Reply> {
    this.#checkOrigin(req);
    const { account, tokenHash } = this.#mustBeSignedIn(req);
    const { newPassword, ...proof } = await readBody(req);
    const good = acceptable(newPassword);
    await this.#checkOwner(req, account, proof);
    const hash = await this.#hasher.hash(good);
    if (!this.#store.changePassword(account.key, account.passwordHash, hash, tokenHash)) throw new Refusal(401, 'wrong_credentials');
    return { status: 200, body: { account: this.#shown(account) } };
  }

  async #delete(req: IncomingMessage): Promise<Reply> {
    this.#checkOrigin(req);
    const { account } = this.#mustBeSignedIn(req);
    await this.#checkOwner(req, account, await readBody(req));
    this.#store.delete(account.key);
    return { status: 200, body: { account: null }, headers: this.#cookie(null) };
  }

  /** Options for the browser to use a passkey: one of `account`'s to confirm, any to sign in. */
  async #challenge(req: IncomingMessage, account: Account | null): Promise<Reply> {
    this.#checkOrigin(req);
    this.#take(this.#limits.challenge, this.#address(req));
    return { status: 200, body: { options: await this.#passkeys.useOptions(account, site(req)) } };
  }

  /** A passkey opens the account for good, so an open session is not enough to add one. */
  async #passkeyOptions(req: IncomingMessage): Promise<Reply> {
    this.#checkOrigin(req);
    const { account } = this.#mustBeSignedIn(req);
    if (this.#store.passkeys(account.key).length >= MAX_PASSKEYS) throw new Refusal(409, 'passkeys_full');
    await this.#checkOwner(req, account, await readBody(req));
    return { status: 200, body: { options: await this.#passkeys.addOptions(account, site(req)) } };
  }

  async #addPasskey(req: IncomingMessage): Promise<Reply> {
    this.#checkOrigin(req);
    const { account } = this.#mustBeSignedIn(req);
    const { made } = await readBody(req);
    if (!(await this.#passkeys.add(account, made, site(req)))) throw new Refusal(400, 'wrong_passkey');
    return { status: 201, body: { account: this.#shown(account) } };
  }

  async #removePasskey(req: IncomingMessage): Promise<Reply> {
    this.#checkOrigin(req);
    const { account } = this.#mustBeSignedIn(req);
    const { id } = await readBody(req);
    if (typeof id !== 'string') throw new Refusal(400, 'bad_request');
    this.#store.removePasskey(account.key, id);
    return { status: 200, body: { account: this.#shown(account) } };
  }

  /** Throws unless the body proves it is the owner: the password, or one of the account's passkeys. */
  async #checkOwner(req: IncomingMessage, account: Account, { password, passkey }: Record<string, unknown>): Promise<void> {
    if (passkey === undefined) return this.#checkPassword(account.loginId, account, password);
    if (!(await this.#passkeys.owner(passkey, site(req), account))) throw new Refusal(401, 'wrong_passkey');
  }

  /**
   * Throws unless `password` is the account's. An unknown ID costs the same work, the same limit and
   * gets the same answer. The attempt is counted before the check and given back if it was right, so
   * many at once cannot slip past the limit.
   */
  async #checkPassword(loginId: string, account: Account | null, password: unknown): Promise<void> {
    if (typeof password !== 'string') throw new Refusal(401, 'wrong_credentials');
    this.#take(this.#limits.wrong, loginId);
    const right = await this.#hasher.matches(password, account?.passwordHash ?? this.#hasher.impossible()).catch((e: unknown) => {
      this.#limits.wrong.giveBack(loginId);
      throw e;
    });
    if (!right) throw new Refusal(401, 'wrong_credentials');
    this.#limits.wrong.giveBack(loginId);
  }

  /** Signs in on this browser, in place of whoever was signed in. */
  #open(req: IncomingMessage, account: Account, status: number): Reply {
    const token = randomBytes(32).toString('base64url');
    if (!this.#store.openSession(hashToken(token), account, this.#now())) throw new Refusal(401, 'wrong_credentials');
    const old = this.#token(req);
    if (old) this.#store.closeSession(hashToken(old));
    return { status, body: { account: this.#shown(account) }, headers: this.#cookie(token) };
  }

  #signedIn(req: IncomingMessage): SignedIn | null {
    const token = this.#token(req);
    if (!token) return null;
    const tokenHash = hashToken(token);
    const s = this.#store.session(tokenHash, this.#oldest());
    return s && { account: s.account, tokenHash };
  }

  #mustBeSignedIn(req: IncomingMessage): SignedIn {
    const me = this.#signedIn(req);
    if (!me) throw new Refusal(401, 'signed_out');
    return me;
  }

  /** What the account's owner gets, and only they: the ID is in it. */
  #shown(a: Account): object {
    return { id: formatLoginId(a.loginId), name: a.name, createdAt: a.createdAt, rating: { value: a.rating, matches: a.rated }, passkeys: this.#store.passkeys(a.key) };
  }

  /** The last moment of use that still counts as signed in. */
  #oldest(): number {
    return this.#now() - SESSION_DAYS * DAY_MS;
  }

  #address(req: IncomingMessage): string {
    return limitKey(clientAddress(req, this.#behindProxy));
  }

  #take(limit: RateLimiter, key: string): void {
    if (!limit.take(key)) throw new Refusal(429, 'too_many', limit.secondsLeft(key));
  }

  /**
   * Requests that change something come from our own pages. A browser always names the origin of such
   * a request; another site cannot fake it.
   */
  #checkOrigin(req: IncomingMessage): void {
    if (!sameOrigin(req.headers.origin, req.headers.host)) throw new Refusal(403, 'foreign_origin');
  }

  /** The `__Host-` prefix makes the browser refuse the cookie without HTTPS or from a subdomain. */
  get #cookieName(): string {
    return this.#behindProxy ? '__Host-session' : 'session';
  }

  #token(req: IncomingMessage): string | null {
    return this.#tokenIn(req.headers.cookie ?? '');
  }

  #tokenIn(cookies: string): string | null {
    for (const part of cookies.split(';')) {
      const [name, value] = part.trim().split('=');
      if (name === this.#cookieName && value) return value;
    }
    return null;
  }

  /** Sets the session cookie, or clears it with null. */
  #cookie(token: string | null): Record<string, string> {
    const age = token === null ? 0 : SESSION_DAYS * 24 * 60 * 60;
    return { 'set-cookie': `${this.#cookieName}=${token ?? ''}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax${this.#behindProxy ? '; Secure' : ''}` };
  }
}

/** Where a page of the history starts, as the last one named it. */
function parseCursor(before: string | null): HistoryCursor | null {
  if (before === null) return null;
  const m = /^(\d{1,15})_([\w-]{1,64})$/.exec(before);
  if (!m) throw new Refusal(400, 'bad_request');
  return { endedAt: Number(m[1]), id: m[2] as string };
}

/** The site a request was sent from, already checked to be ours. */
function site(req: IncomingMessage): Site {
  const { origin, hostname } = new URL(req.headers.origin ?? '');
  return { origin, host: hostname };
}

function newName(): string {
  return callsign(randomInt(CALLSIGN_COUNT));
}

/** Only this is stored: a copy of the database signs nobody in. */
function hashToken(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

function acceptable(password: unknown): string {
  if (typeof password !== 'string') throw new Refusal(400, 'bad_request');
  const problem = passwordProblem(password);
  if (problem) throw new Refusal(400, problem);
  return password;
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (!(req.headers['content-type'] ?? '').startsWith('application/json')) throw new Refusal(415, 'bad_request');
  if (Number(req.headers['content-length'] ?? 0) > MAX_BODY_BYTES) throw new Refusal(413, 'bad_request');
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new Refusal(413, 'bad_request');
    chunks.push(c as Buffer);
  }
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    // Answered below like any other body that is not an object.
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Refusal(400, 'bad_request');
  return parsed as Record<string, unknown>;
}
