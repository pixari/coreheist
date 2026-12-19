import { createServer } from 'node:http';
import type { Server as HttpServer } from 'node:http';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { MatchRoom } from './room.ts';

/** A match server on its own, or attached to an existing HTTP server. */
export function matchServer(http: HttpServer = createServer()): Server {
  const server = new Server({ transport: new WebSocketTransport({ server: http }), logger: quiet });
  server.define('match', MatchRoom);
  return server;
}

const noop = (): void => {};
const quiet = { debug: noop, info: noop, warn: console.warn, error: console.error, log: noop, trace: noop };
