import { describe, expect, it } from 'vitest';
import { canSend, FEEDBACK_MAX, localStore, pageStore, serverStore, toFeedback } from '../src/match/notes.ts';
import type { Note } from '../src/match/notes.ts';

const NOTE: Note = {
  kind: 'match', at: '2026-12-18T14:00:00.000Z', again: true, fun: 4, tags: ['great moment'],
  record: {
    build: 'test', turns: 9, intents: [{ type: 'endTurn' }], result: { winner: 0, reason: 'capture', turn: 9 },
    config: { seed: 1, map: 'alpha', human: { squad: ['runner', 'scout', 'guard'], deck: [] }, bot: { squad: ['runner', 'scout', 'guard'], deck: [] } },
  },
};

describe('notes', () => {
  it('keep a list in local storage', async () => {
    const mem = new Map<string, string>();
    const store = localStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) });
    await store.save(NOTE);
    await store.save({ ...NOTE, kind: 'remark' });
    expect(JSON.parse(mem.get('coreheist.notes')!)).toHaveLength(2);
    expect(store.where).toMatch(/browser/);
  });

  it('go to the page database when the page has one', async () => {
    const saved: [string, unknown][] = [];
    const runtime = { use: async (name: string) => (name === 'db' ? { doc: (path: string) => ({ set: async (d: unknown) => void saved.push([path, d]) }) } : null) };
    const store = await pageStore(runtime);
    expect(store).not.toBeNull();
    await store!.save(NOTE);
    expect(saved[0]![0]).toMatch(/^playtest\/20261218140000000-\d+$/);
    expect(saved[0]![1]).toEqual(NOTE);
  });

  it('fall back when there is no page database', async () => {
    expect(await pageStore(undefined)).toBeNull();
    expect(await pageStore({ use: async () => null })).toBeNull();
    expect(await pageStore({ use: () => new Promise(() => undefined) }, 10)).toBeNull();
  });
});

describe('server notes', () => {
  it('post to the game server when it answers', async () => {
    const posted: string[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      if (url.endsWith('/health')) return new Response('ok');
      posted.push(String(init?.body));
      return new Response('saved', { status: 201 });
    }) as typeof fetch;
    const store = await serverStore(fake);
    await store!.save(NOTE);
    expect(JSON.parse(posted[0]!)).toEqual(NOTE);
  });

  it('are skipped when there is no server', async () => {
    expect(await serverStore((async () => new Response('<html>', { status: 200 })) as typeof fetch)).toBeNull();
    expect(await serverStore((async () => { throw new Error('offline'); }) as typeof fetch)).toBeNull();
  });
});

describe('feedback', () => {
  const device = { width: 390, height: 844, touch: true, browser: 'test' };

  it('needs a mood or a message', () => {
    expect(canSend({ text: '  ' })).toBe(false);
    expect(canSend({ text: '', about: 'bug' })).toBe(false);
    expect(canSend({ text: '', mood: 1 })).toBe(true);
    expect(canSend({ text: 'hi' })).toBe(true);
  });

  it('holds only what the person gave, trimmed and bounded', () => {
    expect(toFeedback({ text: ' hi ', mood: 5 }, 'now', 'b', device)).toEqual({ kind: 'feedback', at: 'now', mood: 5, text: 'hi', build: 'b', device });
    expect(toFeedback({ text: '', mood: 2 }, 'now', 'b', device)).not.toHaveProperty('text');
    expect(toFeedback({ text: 'x'.repeat(FEEDBACK_MAX + 9) }, 'now', 'b', device).text).toHaveLength(FEEDBACK_MAX);
  });

  it('is delivered by a server, not by the browser storage', async () => {
    expect(localStore(null).delivers).toBe(false);
    expect((await serverStore((async () => new Response('ok')) as typeof fetch))!.delivers).toBe(true);
  });
});
