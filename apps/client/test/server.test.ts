import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { createMatch, Recorder } from '@coreheist/rules';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serve } from '../server/serve.ts';

let base = '';
let close: () => void = () => undefined;

beforeAll(async () => {
  const dir = await mkdtemp(join(tmpdir(), 'coreheist-'));
  await mkdir(join(dir, 'dist', 'assets'), { recursive: true });
  await writeFile(join(dir, 'dist', 'index.html'), '<!doctype html><title>t</title>');
  await writeFile(join(dir, 'dist', 'assets', 'a.js'), 'console.log(1)');
  const server = serve({ staticDir: join(dir, 'dist'), notesDir: join(dir, 'data'), token: 'secret' });
  await new Promise<void>((r) => server.listen(0, r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
afterAll(() => close());

describe('server', () => {
  it('serves the client, with index.html for unknown paths', async () => {
    expect(await (await fetch(`${base}/`)).text()).toContain('<title>t</title>');
    expect(await (await fetch(`${base}/somewhere`)).text()).toContain('<title>t</title>');
    const js = await fetch(`${base}/assets/a.js`);
    expect(js.headers.get('content-type')).toMatch(/javascript/);
    expect(js.headers.get('cache-control')).toMatch(/immutable/);
    const escape = await fetch(`${base}/..%2f..%2fetc/passwd`);
    expect(await escape.text()).not.toContain('root:');
  });

  it('keeps notes and shows them only with the token', async () => {
    expect((await fetch(`${base}/api/notes`, { method: 'POST', body: '{"kind":"match","fun":4}' })).status).toBe(201);
    expect((await fetch(`${base}/api/notes`, { method: 'POST', body: 'nope' })).status).toBe(400);
    expect((await fetch(`${base}/api/notes`)).status).toBe(401);
    const res = await fetch(`${base}/api/notes`, { headers: { authorization: 'Bearer secret' } });
    const lines = (await res.text()).trim().split('\n').map((l) => JSON.parse(l) as { fun: number; receivedAt: string });
    expect(lines).toHaveLength(1);
    expect(lines[0]!.fun).toBe(4);
    expect(lines[0]!.receivedAt).toMatch(/^\d{4}-/);
  });

  it('archives notes without deleting them, only with the token', async () => {
    const auth = { authorization: 'Bearer secret' };
    await fetch(`${base}/api/notes`, { method: 'POST', body: '{"kind":"remark","text":"old"}' });
    expect((await fetch(`${base}/api/notes/archive`, { method: 'POST' })).status).toBe(401);
    const archived = await fetch(`${base}/api/notes/archive`, { method: 'POST', headers: auth });
    expect(await archived.text()).toMatch(/^archived [1-9]\d* notes$/);
    expect(await (await fetch(`${base}/api/notes`, { headers: auth })).text()).toBe('');
    await fetch(`${base}/api/notes`, { method: 'POST', body: '{"kind":"remark","text":"new"}' });
    expect(await (await fetch(`${base}/api/notes`, { headers: auth })).text()).toContain('"new"');
    const old = await (await fetch(`${base}/api/notes?archived=1`, { headers: auth })).text();
    expect(old).toContain('"old"');
    expect(old).not.toContain('"new"');
    expect((await fetch(`${base}/api/notes?archived=1`)).status).toBe(401);
  });

  it('keeps match recordings, checks them by replay, and lets only the token read them', async () => {
    const config = { seed: 3, map: 'alpha', squads: [['runner', 'scout', 'guard'], ['runner', 'scout', 'guard']] as const, decks: [['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit'], ['sprint', 'sprint', 'aim', 'aim', 'shield', 'shield', 'medkit', 'medkit']] as const };
    const rec = new Recorder(config);
    const first = createMatch(config).turn.side;
    rec.push(first, { type: 'endTurn' });
    const post = (b: string): Promise<Response> => fetch(`${base}/api/matches`, { method: 'POST', body: b });
    expect((await post(JSON.stringify({ build: 'abc', startedAt: 'x', recording: rec.recording(null) }))).status).toBe(201);
    expect((await post('nope')).status).toBe(400);
    expect((await post('{"recording":{"v":2}}')).status).toBe(400);
    expect((await fetch(`${base}/api/matches`)).status).toBe(401);
    const auth = { authorization: 'Bearer secret' };
    // Writes are queued: give the file a moment.
    await new Promise((r) => setTimeout(r, 100));
    const { days } = (await (await fetch(`${base}/api/matches`, { headers: auth })).json()) as { days: string[] };
    expect(days).toHaveLength(1);
    const file = await fetch(`${base}/api/matches?day=${days[0]}`, { headers: auth });
    const lines = gunzipSync(Buffer.from(await file.arrayBuffer())).toString('utf8').trim().split('\n');
    const match = JSON.parse(lines[0]!) as { mode: string; build: string; verified: boolean; recording: { moves: unknown[] } };
    expect(match.mode).toBe('bot');
    expect(match.build).toBe('abc');
    expect(match.verified).toBe(true);
    expect(match.recording.moves).toHaveLength(1);
    expect((await fetch(`${base}/api/matches?day=../../etc`, { headers: auth })).status).toBe(404);
  });
});
