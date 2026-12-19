import type { Intent, Result } from '@coreheist/rules';
import type { SessionConfig } from './session.ts';

export const TAGS = ['boring', 'confusing', 'too slow', 'bot too strong', 'bot too weak', 'unfair', 'great moment'] as const;
export type Tag = (typeof TAGS)[number];

export interface MatchRecord {
  readonly build: string;
  /** The local match setup; null for a match against a person (the server keeps that one). */
  readonly config: SessionConfig | null;
  readonly online?: { readonly roomId: string; readonly side: number };
  readonly result: Result | null;
  readonly turns: number;
  readonly intents: readonly Intent[];
}

export interface Note {
  /** "match" after a match, "remark" during one. */
  readonly kind: 'match' | 'remark';
  readonly at: string;
  readonly again?: boolean;
  readonly fun?: number;
  readonly tags?: readonly Tag[];
  readonly text?: string;
  readonly record: MatchRecord;
}

export interface NoteStore {
  /** Where notes end up, in words for the person. */
  readonly where: string;
  save(note: Note): Promise<void>;
}

const LOCAL_KEY = 'coreheist.notes';

/** Notes kept in this browser only. */
export function localStore(storage: Pick<Storage, 'getItem' | 'setItem'> | null): NoteStore {
  return {
    where: 'in this browser only',
    async save(note) {
      if (!storage) throw new Error('no storage');
      const all = JSON.parse(storage.getItem(LOCAL_KEY) ?? '[]') as Note[];
      all.push(note);
      storage.setItem(LOCAL_KEY, JSON.stringify(all));
    },
  };
}

interface PageDb {
  doc(path: string): { set(data: unknown): Promise<unknown> };
}

interface PageRuntime {
  use(name: string): Promise<unknown>;
}

/** The hosted page's database, where Claude can read notes; null when the page has none. */
export async function pageStore(runtime: PageRuntime | undefined, timeoutMs = 8000): Promise<NoteStore | null> {
  if (!runtime) return null;
  const db = (await Promise.race([runtime.use('db'), new Promise((r) => setTimeout(() => r(null), timeoutMs))])) as PageDb | null;
  if (!db) return null;
  return {
    where: 'on the prototype page, where Claude can read it',
    async save(note) {
      const id = `${note.at.replace(/[^0-9]/g, '')}-${Math.floor(Math.random() * 1e6)}`;
      await db.doc(`playtest/${id}`).set(JSON.parse(JSON.stringify(note)));
    },
  };
}

/** The prototype's own server (the Coolify deployment); null when it is not there. */
export async function serverStore(fetchFn: typeof fetch, base = './api'): Promise<NoteStore | null> {
  try {
    const ok = await fetchFn(`${base}/health`);
    if (!ok.ok || (await ok.text()) !== 'ok') return null;
  } catch {
    return null;
  }
  return {
    where: 'on the game server',
    async save(note) {
      const r = await fetchFn(`${base}/notes`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(note) });
      if (!r.ok) throw new Error(`server answered ${r.status}`);
    },
  };
}
