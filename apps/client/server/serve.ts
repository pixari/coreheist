/**
 * The prototype's production server: serves the built client, keeps playtest notes and hosts the
 * match server (`@coreheist/server`, WebSocket on the same port). Run with `node server/serve.ts`.
 *
 * Environment: PORT (3000), STATIC_DIR (../dist), NOTES_DIR (./data), NOTES_TOKEN (required to read notes),
 * BEHIND_PROXY (1 in the Docker image: the client address is the last `x-forwarded-for` entry),
 * MAX_DATA_MB (1024: past it, new notes and recordings are refused).
 *
 * Reading with the token: header `Authorization: Bearer <token>` (preferred: it stays out of logs),
 * or `?key=<token>`.
 *
 * Notes: `POST /api/notes` appends one. With the token: `GET /api/notes` reads the new ones,
 * `POST /api/notes/archive` moves them to `archive/` (nothing is ever deleted), and
 * `GET /api/notes?archived=1` reads the archived ones.
 *
 * Match recordings (`<NOTES_DIR>/matches/<day>.ndjson.gz`): online matches are recorded by the match
 * server; `POST /api/matches` takes a match against the bot from the browser, replays it to check it.
 * With the token: `GET /api/matches` lists the days, `GET /api/matches?day=YYYY-MM-DD` downloads one
 * (gzipped NDJSON, one match per line).
 *
 * Player accounts (`<NOTES_DIR>/accounts/`): `/api/account` and `/api/session`, answered by `Accounts` in
 * `@coreheist/server`, which lists the routes.
 *
 * Statistics: `/stats` is the owner's page (it asks for the token once per browser), `GET /api/stats` the same
 * numbers as JSON, with the token.
 */
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { appendFile, mkdir, readdir, readFile, rename, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type OutgoingHttpHeaders, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { isCatalogMap, isGenerated, replayRecording } from '@coreheist/rules';
import type { Recording } from '@coreheist/rules';
import { Accounts, attachMatches, clientAddress, fileSink, limitKey, MatchCounter, RateLimiter, recordingDays, recordingsOf } from '@coreheist/server';
import type { RecordingSink, StoredMatch } from '@coreheist/server';
import { STATS_CSP, statsLogin, statsPage, statsPass, toStats } from './stats.ts';
import type { Stats } from './stats.ts';

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};
/** A note or a recording is a few kilobytes; anything near this is not one. */
export const MAX_BODY_BYTES = 128 * 1024;
/** A recorded match against the bot has a few hundred moves; replaying more is refused. */
export const MAX_RECORDED_MOVES = 3000;
/** Under the data directory; not part of the notes' and recordings' disk budget. */
const ACCOUNTS_DIR = 'accounts';
const STATS_COOKIE = 'coreheist_stats';
const DEFAULT_MAX_DATA_BYTES = 1024 * 1024 * 1024;

/** The owner's self-hosted Umami (cookieless page analytics), the only other origin the page uses. */
const ANALYTICS = 'https://analytics.pixari.dev';

/** Sent with every response. The client loads nothing from elsewhere except the analytics script. */
const SECURITY_HEADERS: OutgoingHttpHeaders = {
  'content-security-policy':
    `default-src 'self'; script-src 'self' ${ANALYTICS}; style-src 'self'; img-src 'self' data: blob:; connect-src 'self' ws: wss: ${ANALYTICS}; ` +
    "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
};

export interface ServeOptions {
  readonly staticDir: string;
  readonly notesDir: string;
  /** Bearer token to read notes; reading is disabled without one. */
  readonly token: string | undefined;
  /** Where match recordings go; by default `<notesDir>/matches`. */
  readonly record?: RecordingSink;
  /** Requests come through a proxy that appends the client to `x-forwarded-for` (Coolify). */
  readonly behindProxy?: boolean;
  /** Bytes notes and recordings may take on disk; past it new ones are refused (507). */
  readonly maxDataBytes?: number;
  /** Notes and recordings allowed per address; by default 30 at once, then one every 10 seconds. */
  readonly writeLimit?: RateLimiter;
  /** Player accounts; without them their routes answer 503 and everything else works. */
  readonly accounts?: Accounts | null;
}

function send(res: ServerResponse, status: number, body: string, type = 'text/plain; charset=utf-8'): void {
  res.writeHead(status, { ...SECURITY_HEADERS, 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
}

class TooLarge extends Error {}

async function body(req: IncomingMessage): Promise<string> {
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > MAX_BODY_BYTES) throw new TooLarge();
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new TooLarge();
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** Reads a JSON body: null if it is not JSON; throws TooLarge past the limit. */
async function json(req: IncomingMessage): Promise<unknown> {
  const text = await body(req);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** Bytes under `dir`, files of every depth, without the entries named in `skip`. */
async function sizeOf(dir: string, skip: readonly string[] = []): Promise<number> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  let total = 0;
  for (const e of entries) {
    if (skip.includes(e.name)) continue;
    const p = join(dir, e.name);
    total += e.isDirectory() ? await sizeOf(p) : await stat(p).then((s) => s.size, () => 0);
  }
  return total;
}

/** Compares a token in constant time (hashes first, so lengths do not leak either). */
function sameToken(given: string, token: string): boolean {
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(token).digest();
  return timingSafeEqual(a, b);
}

/**
 * The checks a recording from a browser must pass before the server spends time replaying it:
 * the shape, a map by name (catalog or generated, never rows sent along) and a bounded length.
 */
export function plausibleRecording(rec: unknown): rec is Recording {
  if (!rec || typeof rec !== 'object') return false;
  const r = rec as Partial<Recording>;
  if (r.v !== 1 || !Array.isArray(r.moves) || r.moves.length > MAX_RECORDED_MOVES) return false;
  const c = r.config;
  if (!c || typeof c !== 'object' || typeof c.seed !== 'number') return false;
  if (typeof c.map !== 'string' || c.map.length > 32 || !(isCatalogMap(c.map) || isGenerated(c.map))) return false;
  return r.moves.every((m) => Array.isArray(m) && m.length === 2 && (m[0] === 0 || m[0] === 1) && typeof m[1] === 'object' && m[1] !== null);
}

async function serveFile(res: ServerResponse, root: string, urlPath: string): Promise<void> {
  const clean = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  const base = resolve(root);
  let file = resolve(join(base, clean));
  if (file !== base && !file.startsWith(base + sep)) return send(res, 403, 'forbidden');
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
    ...SECURITY_HEADERS,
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

/** Opens the accounts. If their file cannot be opened the game still runs, for guests. */
function openAccounts(dir: string, behindProxy: boolean): Accounts | null {
  try {
    return new Accounts({ dir, behindProxy });
  } catch (e) {
    console.error('accounts are unavailable:', e);
    return null;
  }
}

export function serve(opts: ServeOptions): Server {
  const notesFile = join(opts.notesDir, 'notes.jsonl');
  const matchesDir = join(opts.notesDir, 'matches');
  const sink = opts.record ?? fileSink(matchesDir);
  const archiveDir = join(opts.notesDir, 'archive');
  const maxData = opts.maxDataBytes ?? DEFAULT_MAX_DATA_BYTES;
  const counter = new MatchCounter(matchesDir);
  const wrongTokens = new RateLimiter(10, 1 / 30);
  const writes = opts.writeLimit ?? new RateLimiter(30, 1 / 10);
  /** Bytes on disk, counted once at start and then for every write (uncompressed: an upper bound). */
  const used = sizeOf(opts.notesDir, [ACCOUNTS_DIR]).then((n) => ({ n }));
  const record = (m: StoredMatch): void => {
    void used.then((u) => (u.n += JSON.stringify(m).length));
    sink(m);
  };

  /** Checks a public write: 429 past the address's limit, 507 when the disk budget is spent. */
  const admit = async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    if (!writes.take(clientAddress(req, opts.behindProxy ?? false))) {
      res.setHeader('retry-after', '60');
      send(res, 429, 'too many requests');
      return false;
    }
    if ((await used).n >= maxData) {
      console.error('data budget spent: new notes and recordings are refused');
      send(res, 507, 'storage full');
      return false;
    }
    return true;
  };

  const stats = async (): Promise<Stats> => {
    let accounts = null;
    try {
      accounts = opts.accounts?.totals() ?? null;
    } catch (e) {
      console.error('stats: the accounts cannot be read:', e);
    }
    return toStats(await counter.days(), accounts, Date.now());
  };

  /** The owner's page: a form for the token, then a cookie that only this page gets. */
  const serveStats = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    res.setHeader('cache-control', 'no-store');
    const show = (status: number, html: string): void => {
      res.writeHead(status, { ...SECURITY_HEADERS, 'content-security-policy': STATS_CSP, 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
    };
    if (req.method === 'POST') {
      const from = limitKey(clientAddress(req, opts.behindProxy ?? false));
      if (!wrongTokens.take(from)) {
        res.setHeader('retry-after', String(wrongTokens.secondsLeft(from)));
        return show(429, statsLogin('Too many attempts. Wait a minute and try again.'));
      }
      const given = new URLSearchParams(await body(req)).get('key')?.trim() ?? '';
      if (!opts.token || !sameToken(given, opts.token)) return show(401, statsLogin('That is not the token.'));
      wrongTokens.giveBack(from);
      res.setHeader('set-cookie', `${STATS_COOKIE}=${statsPass(opts.token)}; Path=/stats; Max-Age=${90 * 86_400}; HttpOnly; SameSite=Lax${opts.behindProxy ? '; Secure' : ''}`);
      res.writeHead(303, { ...SECURITY_HEADERS, location: '/stats' });
      res.end();
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed');
    const pass = (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${STATS_COOKIE}=`))?.slice(STATS_COOKIE.length + 1);
    if (!opts.token || !pass || !sameToken(pass, statsPass(opts.token))) return show(200, statsLogin());
    show(200, statsPage(await stats()));
  };

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = new URL(req.url ?? '/', 'http://local');
    if (url.pathname === '/api/health') return send(res, 200, 'ok');
    if (/^\/api\/(account|session)(\/|$)/.test(url.pathname)) {
      if (!opts.accounts) return send(res, 503, JSON.stringify({ error: 'unavailable' }), 'application/json');
      const reply = await opts.accounts.handle(req, url);
      for (const [k, v] of Object.entries(reply?.headers ?? {})) res.setHeader(k, v);
      return send(res, reply?.status ?? 404, JSON.stringify(reply?.body ?? { error: 'not_found' }), 'application/json');
    }
    const authorized = (): boolean => {
      const given = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '') || url.searchParams.get('key') || '';
      return !!opts.token && !!given && sameToken(given, opts.token);
    };
    if (url.pathname === '/stats') return serveStats(req, res);
    if (url.pathname === '/api/stats' && req.method === 'GET') {
      if (!authorized()) return send(res, 401, 'unauthorized');
      return send(res, 200, JSON.stringify(await stats()), 'application/json');
    }
    if (url.pathname === '/api/notes' && req.method === 'POST') {
      if (!(await admit(req, res))) return;
      const note = await json(req);
      if (typeof note !== 'object' || note === null || Array.isArray(note)) return send(res, 400, 'bad note');
      const line = JSON.stringify({ ...note, receivedAt: new Date().toISOString() }) + '\n';
      await mkdir(opts.notesDir, { recursive: true });
      await appendFile(notesFile, line);
      (await used).n += Buffer.byteLength(line);
      return send(res, 201, 'saved');
    }
    if (url.pathname === '/api/matches' && req.method === 'POST') {
      if (!(await admit(req, res))) return;
      const posted = (await json(req)) as { build?: unknown; startedAt?: unknown; recording?: unknown } | null;
      if (!posted || typeof posted !== 'object' || !plausibleRecording(posted.recording)) return send(res, 400, 'bad match');
      const rec = posted.recording;
      const startedAt = typeof posted.startedAt === 'string' ? posted.startedAt.slice(0, 40) : '';
      const build = typeof posted.build === 'string' ? posted.build.slice(0, 64) : 'unknown';
      const [id, endedAt, verified] = [randomUUID(), new Date(), verify(rec)];
      record({ id, mode: 'bot', build, startedAt, endedAt: endedAt.toISOString(), recording: rec, verified });
      // Only a match that replays to its result enters the player's history. The person always plays side 0.
      const me = opts.accounts?.seatedBy({ origin: req.headers.origin, host: req.headers.host, cookie: req.headers.cookie });
      if (me && verified && rec.result) {
        const { winner, reason, turn } = rec.result;
        const { map, modifier = 'none', squads } = rec.config;
        opts.accounts?.played({
          id, mode: 'bot', build, endedAt: endedAt.getTime(), map: map as string, modifier, winner, reason, turn,
          seats: [{ kind: 'account', account: me.key, name: null, squad: squads[0] }, { kind: 'bot', account: null, name: null, squad: squads[1] }],
        });
      }
      return send(res, 201, 'saved');
    }
    if (url.pathname === '/api/matches' && req.method === 'GET') {
      if (!authorized()) return send(res, 401, 'unauthorized');
      const day = url.searchParams.get('day');
      if (!day) return send(res, 200, JSON.stringify({ build: SERVER_BUILD, days: await recordingDays(matchesDir) }), 'application/json');
      const file = await recordingsOf(matchesDir, day);
      if (!file) return send(res, 404, 'no recordings that day');
      res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': 'application/gzip', 'content-disposition': `attachment; filename="matches-${day}.ndjson.gz"`, 'cache-control': 'no-store' });
      res.end(file);
      return;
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
  };

  return createServer((req, res) => {
    handle(req, res).catch((e: unknown) => {
      if (e instanceof TooLarge) {
        if (!res.headersSent) send(res, 413, 'too large');
        req.resume();
        return;
      }
      if (e instanceof URIError) {
        if (!res.headersSent) send(res, 400, 'bad request');
        return;
      }
      console.error(`${req.method ?? '?'} ${(req.url ?? '').split('?')[0]}:`, e);
      if (!res.headersSent) send(res, 500, 'error');
      else res.destroy();
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const here = new URL('.', import.meta.url).pathname;
  const port = Number(process.env['PORT'] ?? 3000);
  const notesDir = process.env['NOTES_DIR'] ?? join(here, '..', 'data');
  // One sink for both kinds of match, so that writes to a day's file never interleave.
  const record = fileSink(join(notesDir, 'matches'));
  const behindProxy = process.env['BEHIND_PROXY'] === '1';
  const maxDataBytes = Number(process.env['MAX_DATA_MB'] ?? 1024) * 1024 * 1024;
  const accounts = openAccounts(join(notesDir, ACCOUNTS_DIR), behindProxy);
  const http = serve({ staticDir: process.env['STATIC_DIR'] ?? join(here, '..', 'dist'), notesDir, token: process.env['NOTES_TOKEN'] || undefined, record, behindProxy, maxDataBytes, accounts });
  await attachMatches(http, { record, behindProxy, accounts });
  http.listen(port);
  console.log(`CoreHeist ${SERVER_BUILD} on :${port} (client, notes, matches)`);
  process.on('unhandledRejection', (e) => console.error('unhandled rejection:', e));
}
