/**
 * The prototype's production server: serves the built client, keeps playtest notes and hosts the
 * match server (`@coreheist/server`, WebSocket on the same port). Run with `node server/serve.ts`.
 *
 * Environment: PORT (3000), STATIC_DIR (../dist), NOTES_DIR (./data), NOTES_TOKEN (required to read notes).
 *
 * Notes: `POST /api/notes` appends one. With the token: `GET /api/notes` reads the new ones,
 * `POST /api/notes/archive` moves them to `archive/` (nothing is ever deleted), and
 * `GET /api/notes?archived=1` reads the archived ones.
 *
 * Match recordings (`<NOTES_DIR>/matches/<day>.ndjson.gz`): online matches are recorded by the match
 * server; `POST /api/matches` takes a match against the bot from the browser, replays it to check it.
 * With the token: `GET /api/matches` lists the days, `GET /api/matches?day=YYYY-MM-DD` downloads one
 * (gzipped NDJSON, one match per line).
 */
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { appendFile, mkdir, readdir, readFile, rename, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { replayRecording } from '@coreheist/rules';
import type { Recording } from '@coreheist/rules';
import { attachMatches, fileSink, recordingDays, recordingsOf } from '@coreheist/server';
import type { RecordingSink } from '@coreheist/server';

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};
const MAX_NOTE_BYTES = 512 * 1024;

export interface ServeOptions {
  readonly staticDir: string;
  readonly notesDir: string;
  /** Bearer token to read notes; reading is disabled without one. */
  readonly token: string | undefined;
  /** Where match recordings go; by default `<notesDir>/matches`. */
  readonly record?: RecordingSink;
}

function send(res: ServerResponse, status: number, body: string, type = 'text/plain; charset=utf-8'): void {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
}

async function body(req: IncomingMessage): Promise<string> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_NOTE_BYTES) throw new Error('too large');
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function serveFile(res: ServerResponse, root: string, urlPath: string): Promise<void> {
  const clean = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  let file = resolve(join(root, clean));
  if (!file.startsWith(resolve(root))) return send(res, 403, 'forbidden');
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
  } catch {
    file = join(root, 'index.html');
  }
  try {
    await stat(file);
  } catch {
    return send(res, 404, 'not found');
  }
  const hashed = /[/\\]assets[/\\]/.test(file);
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  createReadStream(file).pipe(res);
}

/** The commit this server runs (Coolify passes SOURCE_COMMIT). */
const SERVER_BUILD = process.env['SOURCE_COMMIT'] || process.env['BUILD'] || 'unknown';

/** Checks a recording from a browser by replaying it; the match is kept either way, marked. */
function verify(recording: Recording): boolean {
  try {
    replayRecording(recording);
    return true;
  } catch {
    return false;
  }
}

export function serve(opts: ServeOptions): Server {
  const notesFile = join(opts.notesDir, 'notes.jsonl');
  const matchesDir = join(opts.notesDir, 'matches');
  const record = opts.record ?? fileSink(matchesDir);
  const archiveDir = join(opts.notesDir, 'archive');
  return createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://local');
      if (url.pathname === '/api/health') return send(res, 200, 'ok');
      if (url.pathname === '/api/notes' && req.method === 'POST') {
        let note: unknown;
        try {
          note = JSON.parse(await body(req));
        } catch {
          return send(res, 400, 'bad note');
        }
        if (typeof note !== 'object' || note === null || Array.isArray(note)) return send(res, 400, 'bad note');
        await mkdir(opts.notesDir, { recursive: true });
        await appendFile(notesFile, JSON.stringify({ ...note, receivedAt: new Date().toISOString() }) + '\n');
        return send(res, 201, 'saved');
      }
      const authorized = (): boolean => {
        const given = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '') || url.searchParams.get('key');
        return !!opts.token && given === opts.token;
      };
      if (url.pathname === '/api/matches' && req.method === 'POST') {
        let posted: { build?: unknown; startedAt?: unknown; recording?: unknown };
        try {
          posted = JSON.parse(await body(req)) as typeof posted;
        } catch {
          return send(res, 400, 'bad match');
        }
        const rec = posted.recording as Recording | undefined;
        if (!rec || typeof rec !== 'object' || rec.v !== 1 || !Array.isArray(rec.moves) || typeof rec.config !== 'object') return send(res, 400, 'bad match');
        const startedAt = typeof posted.startedAt === 'string' ? posted.startedAt.slice(0, 40) : '';
        const build = typeof posted.build === 'string' ? posted.build.slice(0, 64) : 'unknown';
        record({ id: randomUUID(), mode: 'bot', build, startedAt, endedAt: new Date().toISOString(), recording: rec, verified: verify(rec) });
        return send(res, 201, 'saved');
      }
      if (url.pathname === '/api/matches' && req.method === 'GET') {
        if (!authorized()) return send(res, 401, 'unauthorized');
        const day = url.searchParams.get('day');
        if (!day) return send(res, 200, JSON.stringify({ build: SERVER_BUILD, days: await recordingDays(matchesDir) }), 'application/json');
        const file = await recordingsOf(matchesDir, day);
        if (!file) return send(res, 404, 'no recordings that day');
        res.writeHead(200, { 'content-type': 'application/gzip', 'content-disposition': `attachment; filename="matches-${day}.ndjson.gz"`, 'cache-control': 'no-store' });
        return res.end(file);
      }
      if (url.pathname === '/api/notes' && req.method === 'GET') {
        if (!authorized()) return send(res, 401, 'unauthorized');
        if (url.searchParams.get('archived') === '1') {
          const files = (await readdir(archiveDir).catch(() => [] as string[])).filter((f) => f.endsWith('.jsonl')).sort();
          const parts = await Promise.all(files.map((f) => readFile(join(archiveDir, f), 'utf8')));
          return send(res, 200, parts.join(''), 'application/x-ndjson');
        }
        return send(res, 200, await readFile(notesFile, 'utf8').catch(() => ''), 'application/x-ndjson');
      }
      if (url.pathname === '/api/notes/archive' && req.method === 'POST') {
        if (!authorized()) return send(res, 401, 'unauthorized');
        const current = await readFile(notesFile, 'utf8').catch(() => '');
        const count = current.split('\n').filter((l) => l.trim()).length;
        if (!count) return send(res, 200, 'archived 0 notes');
        await mkdir(archiveDir, { recursive: true });
        await rename(notesFile, join(archiveDir, `notes-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`));
        return send(res, 200, `archived ${count} notes`);
      }
      if (url.pathname.startsWith('/api/')) return send(res, 404, 'not found');
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed');
      return serveFile(res, opts.staticDir, url.pathname);
    })().catch(() => send(res, 500, 'error'));
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const here = new URL('.', import.meta.url).pathname;
  const port = Number(process.env['PORT'] ?? 3000);
  const notesDir = process.env['NOTES_DIR'] ?? join(here, '..', 'data');
  // One sink for both kinds of match, so that writes to a day's file never interleave.
  const record = fileSink(join(notesDir, 'matches'));
  const http = serve({ staticDir: process.env['STATIC_DIR'] ?? join(here, '..', 'dist'), notesDir, token: process.env['NOTES_TOKEN'] || undefined, record });
  await attachMatches(http, { record });
  http.listen(port);
  console.log(`CoreHeist on :${port} (client, notes, matches)`);
}
