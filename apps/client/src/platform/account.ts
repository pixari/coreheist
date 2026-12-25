import type { PasskeyDevice } from './passkeys.ts';

/** The account routes of our server (`packages/server`, `Accounts`). The session is a cookie the page never sees. */

export interface Account {
  /** Private: only this player ever sees it. */
  readonly id: string;
  readonly name: string;
  readonly createdAt: number;
  /** Elo, and the rated matches behind it. */
  readonly rating: { readonly value: number; readonly matches: number };
  readonly passkeys: readonly { readonly id: string; readonly createdAt: number }[];
}

/** How the player shows that the account is theirs before something that matters. */
export type Proof = { readonly password: string } | 'passkey';

export interface Failure {
  /** The server's word for it, or `offline` (no answer) and `unavailable` (no accounts here). */
  readonly error: string;
  /** Seconds to wait before another try. */
  readonly retryAfter?: number;
}

export type Answer = { readonly ok: true; readonly account: Account | null } | ({ readonly ok: false } & Failure);

export interface AccountApi {
  current(): Promise<Answer>;
  create(password: string, name: string): Promise<Answer>;
  signIn(id: string, password: string): Promise<Answer>;
  signOut(everywhere: boolean): Promise<Answer>;
  rename(): Promise<Answer>;
  changePassword(proof: Proof, newPassword: string): Promise<Answer>;
  remove(proof: Proof): Promise<Answer>;
  /** Signs in with a passkey of this device, without an ID. */
  passkeySignIn(): Promise<Answer>;
  addPasskey(proof: Proof): Promise<Answer>;
  removePasskey(id: string): Promise<Answer>;
}

interface Data {
  readonly account?: Account | null;
  readonly options?: unknown;
  readonly error?: string;
  readonly retryAfter?: number;
}
type Sent = { readonly ok: true; readonly data: Data } | ({ readonly ok: false } & Failure);

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export function accountApi(fetch: Fetch, device: PasskeyDevice): AccountApi {
  const send = async (method: string, path: string, body?: object): Promise<Sent> => {
    let res: Response;
    try {
      res = await fetch(path, { method, ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    } catch {
      return { ok: false, error: 'offline' };
    }
    const data = (await res.json().catch(() => null)) as Data | null;
    if (res.ok && data) return { ok: true, data };
    // A page served without our server (a preview) answers with something else entirely.
    return { ok: false, error: data?.error ?? 'unavailable', ...(data?.retryAfter ? { retryAfter: data.retryAfter } : {}) };
  };
  const ask = async (method: string, path: string, body?: object): Promise<Answer> => {
    const sent = await send(method, path, body);
    if (!sent.ok) return sent;
    return sent.data.account === undefined ? { ok: false, error: 'unavailable' } : { ok: true, account: sent.data.account };
  };
  /** Asks the server for a challenge and the device for its answer, then goes on with it. */
  const withPasskey = async (path: string, body: object, act: 'make' | 'use', then: (answer: unknown) => Promise<Answer>): Promise<Answer> => {
    const sent = await send('POST', path, body);
    if (!sent.ok) return sent;
    const said = await device[act](sent.data.options);
    return said.ok ? then(said.answer) : said;
  };
  const prove = (proof: Proof, then: (proof: object) => Promise<Answer>): Promise<Answer> =>
    proof === 'passkey' ? withPasskey('/api/account/confirm', {}, 'use', (passkey) => then({ passkey })) : then(proof);
  return {
    current: () => ask('GET', '/api/account'),
    create: (password, name) => ask('POST', '/api/account', { password, name }),
    signIn: (id, password) => ask('POST', '/api/session', { id, password }),
    signOut: (everywhere) => ask('DELETE', `/api/session${everywhere ? '?all=1' : ''}`),
    rename: () => ask('POST', '/api/account/name'),
    changePassword: (proof, newPassword) => prove(proof, (p) => ask('POST', '/api/account/password', { ...p, newPassword })),
    remove: (proof) => prove(proof, (p) => ask('DELETE', '/api/account', p)),
    passkeySignIn: () => withPasskey('/api/session/passkey', {}, 'use', (passkey) => ask('POST', '/api/session', { passkey })),
    addPasskey: (proof) => prove(proof, (p) => withPasskey('/api/account/passkeys/options', p, 'make', (made) => ask('POST', '/api/account/passkeys', { made }))),
    removePasskey: (id) => ask('DELETE', '/api/account/passkeys', { id }),
  };
}
