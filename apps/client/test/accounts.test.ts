import { mkdtempSync, readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isCallsign } from '@coreheist/rules';
import { Accounts } from '@coreheist/server';
import { afterEach, describe, expect, it } from 'vitest';
import { serve } from '../server/serve.ts';

const DAY = 24 * 60 * 60 * 1000;
const PASSWORD = 'una volpe nella nebbia';

interface Answer {
  status: number;
  error?: string;
  account?: { id: string; name: string } | null;
  retryAfter?: number;
  cookie: string | null;
  headers: Headers;
}

const open: { http: Server; accounts: Accounts }[] = [];
afterEach(() => {
  for (const { http, accounts } of open.splice(0)) {
    http.close();
    accounts.close();
  }
});

/** The real HTTP server with accounts, and browsers that keep their cookie. */
async function start(opts: { behindProxy?: boolean } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'accounts-'));
  const clock = { now: Date.now() };
  const behindProxy = opts.behindProxy ?? false;
  const accounts = new Accounts({ dir, behindProxy, now: () => clock.now });
  const http = serve({ staticDir: dir, notesDir: dir, token: undefined, behindProxy, accounts });
  open.push({ http, accounts });
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  const browser = (address = '1.1.1.1') => {
    let jar = '';
    return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Answer> => {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: { origin: base, 'x-forwarded-for': address, ...(jar ? { cookie: jar } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
        ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
      });
      const cookie = res.headers.get('set-cookie');
      if (cookie) jar = cookie.includes('Max-Age=0') ? '' : (cookie.split(';')[0] ?? '');
      return { ...((await res.json()) as object), status: res.status, cookie, headers: res.headers };
    };
  };
  return { dir, clock, browser };
}

describe('accounts over HTTP', () => {
  it('creates an account from a password alone and signs in with its ID elsewhere', async () => {
    const { browser } = await start();
    const phone = browser();
    expect((await phone('GET', '/api/account')).account).toBeNull();
    const made = await phone('POST', '/api/account', { password: PASSWORD });
    expect(made.status).toBe(201);
    expect(made.account!.id).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    expect(isCallsign(made.account!.name)).toBe(true);
    expect(made.cookie).toMatch(/HttpOnly; SameSite=Lax/);
    expect(made.headers.get('cache-control')).toBe('no-store');
    expect((await phone('GET', '/api/account')).account).toEqual(made.account);

    const computer = browser();
    const typed = made.account!.id.toLowerCase().replaceAll('-', '');
    expect((await computer('POST', '/api/session', { id: typed, password: PASSWORD })).account).toEqual(made.account);
  });

  it('refuses weak passwords and says why', async () => {
    const b = (await start()).browser();
    expect(await b('POST', '/api/account', { password: 'short' })).toMatchObject({ status: 400, error: 'password_short' });
    expect(await b('POST', '/api/account', { password: 'password1234' })).toMatchObject({ status: 400, error: 'password_common' });
    expect((await b('POST', '/api/account', { password: 12 })).status).toBe(400);
    expect((await b('POST', '/api/account', '{')).status).toBe(400);
    expect((await b('POST', '/api/account', { password: 'x'.repeat(20_000) })).status).toBe(413);
    expect((await b('POST', '/api/account', `{"password":"${PASSWORD}"}`, { 'content-type': 'text/plain' })).status).toBe(415);
  });

  it('answers alike for a wrong password and an unknown ID', async () => {
    const { browser } = await start();
    const { account } = await browser()('POST', '/api/account', { password: PASSWORD });
    const b = browser();
    const wrong = await b('POST', '/api/session', { id: account!.id, password: 'another long one' });
    const unknown = await b('POST', '/api/session', { id: '0000-0000-0000', password: 'another long one' });
    expect(wrong).toMatchObject({ status: 401, error: 'wrong_credentials', cookie: null });
    expect({ ...unknown, headers: null }).toEqual({ ...wrong, headers: null });
  });

  it('refuses requests from other sites, and those that name no origin', async () => {
    const { browser } = await start();
    const b = browser();
    await b('POST', '/api/account', { password: PASSWORD });
    for (const origin of ['https://evil.example', 'null', '']) {
      expect((await b('DELETE', '/api/session', undefined, { origin })).status).toBe(403);
      expect((await b('POST', '/api/account', { password: PASSWORD }, { origin })).status).toBe(403);
    }
    expect((await b('GET', '/api/account')).account).not.toBeNull();
  });

  it('changing the password signs out every other device', async () => {
    const { browser } = await start();
    const [phone, computer] = [browser(), browser()];
    const { account } = await phone('POST', '/api/account', { password: PASSWORD });
    await computer('POST', '/api/session', { id: account!.id, password: PASSWORD });
    const newPassword = 'una lince sul tetto';
    expect((await phone('POST', '/api/account/password', { password: 'not this one!', newPassword })).status).toBe(401);
    expect(await phone('POST', '/api/account/password', { password: PASSWORD, newPassword: 'short' })).toMatchObject({ error: 'password_short' });
    expect((await phone('POST', '/api/account/password', { password: PASSWORD, newPassword })).status).toBe(200);
    expect((await phone('GET', '/api/account')).account).not.toBeNull();
    expect((await computer('GET', '/api/account')).account).toBeNull();
    expect((await computer('POST', '/api/session', { id: account!.id, password: PASSWORD })).status).toBe(401);
    expect((await computer('POST', '/api/session', { id: account!.id, password: newPassword })).status).toBe(200);
  });

  it('signs out here or everywhere', async () => {
    const { browser } = await start();
    const [phone, computer, tablet] = [browser(), browser(), browser()];
    const { account } = await phone('POST', '/api/account', { password: PASSWORD });
    for (const b of [computer, tablet]) await b('POST', '/api/session', { id: account!.id, password: PASSWORD });
    await tablet('DELETE', '/api/session');
    expect((await tablet('GET', '/api/account')).account).toBeNull();
    expect((await computer('GET', '/api/account')).account).not.toBeNull();
    await phone('DELETE', '/api/session?all=1');
    expect((await computer('GET', '/api/account')).account).toBeNull();
  });

  it('keeps the call sign the player had as a guest, if the game made it', async () => {
    const { browser } = await start();
    expect((await browser()('POST', '/api/account', { password: PASSWORD, name: 'Silent Fox 27' })).account!.name).toBe('Silent Fox 27');
    expect(isCallsign((await browser()('POST', '/api/account', { password: PASSWORD, name: 'Evil Name 27' })).account!.name)).toBe(true);
  });

  it('gives another name, never one typed', async () => {
    const { browser } = await start();
    const b = browser();
    expect((await b('POST', '/api/account/name')).status).toBe(401);
    const { account } = await b('POST', '/api/account', { password: PASSWORD });
    const renamed = await b('POST', '/api/account/name', { name: 'Evil' });
    expect(renamed.account!.name).not.toBe(account!.name);
    expect(isCallsign(renamed.account!.name)).toBe(true);
    expect((await b('GET', '/api/account')).account!.name).toBe(renamed.account!.name);
  });

  it('deletes the account after checking the password', async () => {
    const { browser } = await start();
    const b = browser();
    const { account } = await b('POST', '/api/account', { password: PASSWORD });
    expect((await b('DELETE', '/api/account', { password: 'not this one!' })).status).toBe(401);
    expect((await b('DELETE', '/api/account', { password: PASSWORD })).status).toBe(200);
    expect((await b('GET', '/api/account')).account).toBeNull();
    expect((await b('POST', '/api/session', { id: account!.id, password: PASSWORD })).status).toBe(401);
  });

  it('a sign-in lasts 90 days from its last use', async () => {
    const { browser, clock } = await start();
    const b = browser();
    await b('POST', '/api/account', { password: PASSWORD });
    clock.now += 80 * DAY;
    const used = await b('GET', '/api/account');
    expect(used.account).not.toBeNull();
    expect(used.cookie).toContain(`Max-Age=${90 * 24 * 60 * 60}`);
    clock.now += 80 * DAY;
    expect((await b('GET', '/api/account')).account).not.toBeNull();
    clock.now += 91 * DAY;
    expect((await b('GET', '/api/account')).account).toBeNull();
  });

  it('limits new accounts per address', async () => {
    const { browser } = await start({ behindProxy: true });
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await browser('9.9.9.9')('POST', '/api/account', { password: PASSWORD })).status);
    expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);
    expect((await browser('8.8.8.8')('POST', '/api/account', { password: PASSWORD })).status).toBe(201);
  });

  it('limits wrong passwords per ID, from any address, even all at once', async () => {
    const { browser, clock } = await start({ behindProxy: true });
    const { account } = await browser()('POST', '/api/account', { password: PASSWORD });
    const tries = await Promise.all(Array.from({ length: 14 }, (_, i) => browser(`2.2.2.${i}`)('POST', '/api/session', { id: account!.id, password: 'not this one!' })));
    expect(tries.filter((t) => t.status === 401)).toHaveLength(10);
    const refused = tries.filter((t) => t.status === 429);
    expect(refused).toHaveLength(4);
    expect(refused[0]).toMatchObject({ error: 'too_many', retryAfter: 300 });
    expect((await browser('3.3.3.3')('POST', '/api/session', { id: account!.id, password: PASSWORD })).status).toBe(429);
    clock.now += 300_000;
    expect((await browser('3.3.3.3')('POST', '/api/session', { id: account!.id, password: PASSWORD })).status).toBe(200);
  });

  it('uses a cookie bound to this host over HTTPS in production', async () => {
    const { browser } = await start({ behindProxy: true });
    const made = await browser()('POST', '/api/account', { password: PASSWORD });
    expect(made.cookie).toMatch(/^__Host-session=[\w-]{43}; Path=\/; .*Secure$/);
  });

  it('stores neither the password, nor the session, nor the address', async () => {
    const { browser, dir } = await start({ behindProxy: true });
    const made = await browser('203.0.113.77')('POST', '/api/account', { password: PASSWORD });
    const token = /=([\w-]{43})/.exec(made.cookie ?? '')![1]!;
    const bytes = ['accounts.db', 'accounts.db-wal'].map((f) => readFileSync(join(dir, f), 'latin1')).join('');
    expect(bytes).toContain(made.account!.id.replaceAll('-', ''));
    for (const secret of [PASSWORD, token, '203.0.113.77']) expect(bytes).not.toContain(secret);
  });

  it('leaves the rest of the site alone when accounts cannot be opened', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'accounts-'));
    const http = serve({ staticDir: dir, notesDir: dir, token: undefined, accounts: null });
    await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
    expect((await fetch(`${base}/api/account`)).status).toBe(503);
    expect((await fetch(`${base}/api/health`)).status).toBe(200);
    http.close();
  });
});
