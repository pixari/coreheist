import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { request } from 'node:http';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Accounts, attachMatches, RateLimiter } from '@coreheist/server';
import type { HistoryEntry, StoredMatch } from '@coreheist/server';
import { afterEach, expect } from 'vitest';
import { serve } from '../server/serve.ts';

export const PASSWORD = 'una volpe nella nebbia';

const open: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const close of open.splice(0)) await close();
});

/** The real server: pages, accounts and online matches on one port. */
export async function start(disconnectSeconds = 1, startSeconds = 15) {
  const dir = mkdtempSync(join(tmpdir(), 'history-'));
  const accounts = new Accounts({ dir, behindProxy: false });
  const recorded: StoredMatch[] = [];
  const record = (m: StoredMatch): void => void recorded.push(m);
  const http: Server = serve({ staticDir: dir, notesDir: dir, token: undefined, record, accounts });
  const matches = await attachMatches(http, { record, accounts, disconnectSeconds, startSeconds, matchmakeLimit: new RateLimiter(10_000, 1000) });
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
  open.push(async () => {
    await matches.gracefullyShutdown(false);
    http.close();
    accounts.close();
  });
  const base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  const call = async (method: string, path: string, headers: Record<string, string>, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { origin: base, ...headers, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0] ?? '', body: res.headers.get('content-type')?.startsWith('application/json') ? ((await res.json()) as unknown) : null };
  };
  let made = 0;
  const player = async () => {
    // A new address now and then: one may create only a few accounts in a row.
    const address = `127.0.0.${2 + Math.floor(made++ / 4)}`;
    const { account, cookie } = await signUp(base, address);
    const headers = { origin: base, cookie };
    const history = async (before = '') => {
      const r = await call('GET', `/api/account/matches${before && `?before=${before}`}`, headers);
      expect(r.status).toBe(200);
      return r.body as { matches: HistoryEntry[]; next: string | null };
    };
    return { ...account, headers, history };
  };
  return { base, call, player, recorded, accounts };
}

/** Creates an account from an address of the loopback network. */
function signUp(base: string, localAddress: string): Promise<{ account: { id: string; name: string }; cookie: string }> {
  return new Promise((resolve, reject) => {
    const req = request(`${base}/api/account`, { method: 'POST', localAddress, headers: { origin: base, 'content-type': 'application/json' } }, (res) => {
      let text = '';
      res.on('data', (d) => (text += String(d)));
      res.on('end', () => resolve({ account: (JSON.parse(text) as { account: { id: string; name: string } }).account, cookie: res.headers['set-cookie']?.[0]?.split(';')[0] ?? '' }));
    });
    req.on('error', reject);
    req.end(JSON.stringify({ password: PASSWORD }));
  });
}
