import { BUILD } from '../platform/build.ts';
import type { Session } from './session.ts';

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; keepalive: boolean }) => Promise<{ ok: boolean }>;

const sent = new WeakSet<Session>();

/**
 * Sends a match against the bot to the server's archive (`POST /api/matches`), once per match:
 * when it ends, or when the person leaves it unfinished. Nothing is shown to the person; where
 * there is no server (the hosted preview), the request simply fails.
 */
export function sendRecording(fetch: Fetch, session: Session): void {
  if (sent.has(session) || session.moves === 0) return;
  sent.add(session);
  const body = JSON.stringify({ build: BUILD, startedAt: session.startedAt, recording: session.recording() });
  void fetch('/api/matches', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => undefined);
}
