import { mkdtempSync } from 'node:fs';
import { appendFile, mkdir } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { Accounts } from '@coreheist/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { serve } from '../server/serve.ts';
import type { ServeOptions } from '../server/serve.ts';
import { toStats } from '../server/stats.ts';

const open: (() => void)[] = [];
afterEach(() => { for (const close of open.splice(0)) close(); });

const today = new Date().toISOString().slice(0, 10);
const auth = { authorization: 'Bearer secret' };
const member = (mode: 'bot' | 'online', finished: boolean): Buffer =>
  gzipSync(JSON.stringify({ mode, recording: { result: finished ? { winner: 0, reason: 'capture', turn: 9 } : null } }) + '\n');

async function start(extra: Partial<ServeOptions> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'stats-'));
  const day = join(dir, 'matches', `${today}.ndjson.gz`);
  await mkdir(join(dir, 'matches'));
  await appendFile(day, Buffer.concat([member('bot', true), member('bot', false), member('online', true)]));
  const accounts = new Accounts({ dir: join(dir, 'accounts') });
  const server = serve({ staticDir: dir, notesDir: dir, token: 'secret', accounts, ...extra });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  open.push(() => { server.close(); accounts.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const enter = (key: string) => fetch(`${base}/stats`, { method: 'POST', body: new URLSearchParams({ key }), redirect: 'manual' });
  const json = async () => (await (await fetch(`${base}/api/stats`, { headers: auth })).json()) as ReturnType<typeof toStats>;
  return { base, day, accounts, enter, json };
}

describe('statistics', () => {
  it('counts matches by day, reads a day again when it grows, and keeps what comes before a damaged end', async () => {
    const { day, json } = await start();
    expect(await json()).toMatchObject({ bot: { started: 2, finished: 1 }, online: { started: 1, finished: 1 }, days: [{ day: today }] });
    await appendFile(day, member('bot', true));
    expect((await json()).bot).toEqual({ started: 3, finished: 2 });
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await appendFile(day, member('online', true).subarray(0, 20));
    expect(await json()).toMatchObject({ bot: { started: 3, finished: 2 }, online: { started: 1 } });
    quiet.mockRestore();
  });

  it('counts accounts, and those with one and two finished matches; a deleted one leaves', async () => {
    const { base, accounts, json } = await start();
    const cookies: string[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await fetch(`${base}/api/account`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ password: 'una volpe nella nebbia' }) });
      cookies.push(res.headers.get('set-cookie')!.split(';')[0]!);
    }
    const play = (id: string, cookie: string): void => {
      const me = accounts.seatedBy({ origin: base, host: base.slice(7), cookie })!;
      accounts.played({
        id, mode: 'bot', build: 'test', endedAt: Date.now(), map: 'alpha', modifier: 'none', winner: 0, reason: 'capture', turn: 9,
        seats: [{ kind: 'account', account: me.key, name: null, squad: ['runner', 'scout', 'guard'] }, { kind: 'bot', account: null, name: null, squad: ['runner', 'scout', 'guard'] }],
      });
    };
    play('a', cookies[0]!);
    play('b', cookies[0]!);
    play('c', cookies[1]!);
    const s = await json();
    expect(s.accounts).toEqual({ total: 3, playedOnce: 2, playedTwice: 1 });
    expect(s.days[0]!.newAccounts).toBe(3);
    await fetch(`${base}/api/account`, { method: 'DELETE', headers: { origin: base, cookie: cookies[0]!, 'content-type': 'application/json' }, body: JSON.stringify({ password: 'una volpe nella nebbia' }) });
    expect((await json()).accounts).toEqual({ total: 2, playedOnce: 1, playedTwice: 0 });
  });

  it('shows nothing without the token, and opens once per browser with it', async () => {
    const { base, enter } = await start();
    expect((await fetch(`${base}/api/stats`)).status).toBe(401);
    const shut = await (await fetch(`${base}/stats`)).text();
    expect(shut).toContain('type="password"');
    expect(shut).not.toContain('<table');
    const wrong = await enter('secre');
    expect(wrong.status).toBe(401);
    expect(wrong.headers.get('set-cookie')).toBeNull();
    const right = await enter('secret');
    expect(right.status).toBe(303);
    const cookie = right.headers.get('set-cookie')!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).not.toContain('secret');
    const page = await fetch(`${base}/stats`, { headers: { cookie: cookie.split(';')[0]! } });
    expect(page.headers.get('cache-control')).toBe('no-store');
    expect(await page.text()).toContain('<table');
    expect(await (await fetch(`${base}/stats`, { headers: { cookie: 'coreheist_stats=forged' } })).text()).not.toContain('<table');
  });

  it('stops an address that keeps guessing', async () => {
    const { enter } = await start();
    for (let i = 0; i < 10; i++) expect((await enter(`guess ${i}`)).status).toBe(401);
    expect((await enter('secret')).status).toBe(429);
  });

  it('stays shut when the server has no token', async () => {
    const { base, enter } = await start({ token: undefined });
    expect((await enter('')).status).toBe(401);
    expect((await fetch(`${base}/api/stats`, { headers: { authorization: 'Bearer ' } })).status).toBe(401);
  });

  it('still shows the matches when the accounts are unavailable', async () => {
    const { base, enter, json } = await start({ accounts: null });
    expect(await json()).toMatchObject({ accounts: null, bot: { started: 2 } });
    const cookie = (await enter('secret')).headers.get('set-cookie')!.split(';')[0]!;
    expect(await (await fetch(`${base}/stats`, { headers: { cookie } })).text()).toContain('accounts cannot be read');
  });

  it('lists the quiet days too, newest first', () => {
    const played = { bot: { started: 1, finished: 0 }, online: { started: 0, finished: 0 } };
    const s = toStats(new Map([['2026-12-30', played]]), null, Date.parse('2027-01-01T10:00:00Z'));
    expect(s.days.map((d) => [d.day, d.bot.started])).toEqual([['2027-01-01', 0], ['2026-12-31', 0], ['2026-12-30', 1]]);
  });
});
