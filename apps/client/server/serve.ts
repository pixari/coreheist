/**
 * The prototype's production server: serves the built client, keeps playtest notes and hosts the
 * match server (`@coreheist/server`, WebSocket on the same port). Run with `node server/serve.ts`.
 *
 * Environment: PORT (3000), STATIC_DIR (../dist), NOTES_DIR (./data), NOTES_TOKEN (required to read notes).
 *
 * Notes: `POST /api/notes` appends one. With the token: `GET /api/notes` reads the new ones,
 * `POST /api/notes/archive` moves them to `archive/` (nothing is ever deleted), and
 * `GET /api/notes?archived=1` reads the archived ones.
 */
import { createReadStream } from 'node:fs';
import { appendFile, mkdir, readdir, readFile, rename, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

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

export function serve(opts: ServeOptions): Server {
  const notesFile = join(opts.notesDir, 'notes.jsonl');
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
  const http = serve({
    staticDir: process.env['STATIC_DIR'] ?? join(here, '..', 'dist'),
    notesDir: process.env['NOTES_DIR'] ?? join(here, '..', 'data'),
    token: process.env['NOTES_TOKEN'] || undefined,
  });
  const { attachMatches } = await import('@coreheist/server');
  await attachMatches(http);
  http.listen(port);
  console.log(`CoreHeist on :${port} (client, notes, matches)`);
}
