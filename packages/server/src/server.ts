import { createServer } from 'node:http';
import type { IncomingMessage, Server as HttpServer, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { clientAddress, RateLimiter } from './limits.ts';
import { DISCONNECT_SECONDS, MatchRoom, TURN_SECONDS } from './room.ts';
import type { RecordingSink } from './recordings.ts';

export interface MatchServerOptions {
  /** Seconds per turn (tests use a short one). */
  readonly turnSeconds?: number;
  /** Where matches are recorded. */
  readonly record?: RecordingSink;
  /** Total seconds a player may be disconnected during a match (tests use a short one). */
  readonly disconnectSeconds?: number;
  /** Requests come through a proxy that appends the client to `x-forwarded-for` (Coolify). */
  readonly behindProxy?: boolean;
  /** Matchmaking requests allowed per address; by default 20 at once, then one every 3 seconds. */
  readonly matchmakeLimit?: RateLimiter;
}

/** A match server on its own, or attached to an existing HTTP server. */
export function matchServer(http: HttpServer = createServer(), opts: MatchServerOptions = {}): Server {
  const server = new Server({ transport: new WebSocketTransport({ server: http }), logger: quiet });
  const seconds: number = opts.turnSeconds ?? TURN_SECONDS;
  const sink: RecordingSink | null = opts.record ?? null;
  const away: number = opts.disconnectSeconds ?? DISCONNECT_SECONDS;
  server.define('match', class extends MatchRoom {
    override turnSeconds = seconds;
    override record = sink;
    override disconnectSeconds = away;
  });
  return server;
}

const noop = (): void => {};
const quiet = { debug: noop, info: noop, warn: console.warn, error: console.error, log: noop, trace: noop };

/**
 * Adds matches to an existing HTTP server without touching its other routes: the match server
 * runs on an internal, unexposed server, and this one hands it the WebSocket upgrades and the
 * `/matchmake/` requests.
 */
export async function attachMatches(http: HttpServer, opts: MatchServerOptions = {}): Promise<Server> {
  const inner = createServer();
  const server = matchServer(inner, opts);
  await server.listen(0, '127.0.0.1');
  const app = http.listeners('request') as ((req: IncomingMessage, res: ServerResponse) => void)[];
  http.removeAllListeners('request');
  const limit = opts.matchmakeLimit ?? new RateLimiter(20, 1 / 3);
  http.on('request', (req: IncomingMessage, res: ServerResponse) => {
    if ((req.url ?? '').startsWith('/matchmake/')) {
      // Every matchmaking request may create a room: a flood must not fill the server.
      if (req.method === 'POST' && !limit.take(clientAddress(req, opts.behindProxy ?? false))) {
        res.writeHead(429, { 'content-type': 'application/json', 'retry-after': '10' });
        res.end(JSON.stringify({ code: 429, error: 'too many requests' }));
        return;
      }
      inner.emit('request', req, res);
    } else for (const l of app) l.call(http, req, res);
  });
  http.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => inner.emit('upgrade', req, socket, head));
  return server;
}
