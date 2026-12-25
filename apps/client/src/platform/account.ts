/** The account routes of our server (`packages/server`, `Accounts`). The session is a cookie the page never sees. */

export interface Account {
  /** Private: only this player ever sees it. */
  readonly id: string;
  readonly name: string;
  readonly createdAt: number;
}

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
  changePassword(password: string, newPassword: string): Promise<Answer>;
  remove(password: string): Promise<Answer>;
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export function accountApi(fetch: Fetch): AccountApi {
  const ask = async (method: string, path: string, body?: object): Promise<Answer> => {
    let res: Response;
    try {
      res = await fetch(path, { method, ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    } catch {
      return { ok: false, error: 'offline' };
    }
    const data = (await res.json().catch(() => null)) as { account?: Account | null; error?: string; retryAfter?: number } | null;
    if (res.ok && data && data.account !== undefined) return { ok: true, account: data.account };
    // A page served without our server (a preview) answers with something else entirely.
    return { ok: false, error: data?.error ?? 'unavailable', ...(data?.retryAfter ? { retryAfter: data.retryAfter } : {}) };
  };
  return {
    current: () => ask('GET', '/api/account'),
    create: (password, name) => ask('POST', '/api/account', { password, name }),
    signIn: (id, password) => ask('POST', '/api/session', { id, password }),
    signOut: (everywhere) => ask('DELETE', `/api/session${everywhere ? '?all=1' : ''}`),
    rename: () => ask('POST', '/api/account/name'),
    changePassword: (password, newPassword) => ask('POST', '/api/account/password', { password, newPassword }),
    remove: (password) => ask('DELETE', '/api/account', { password }),
  };
}
