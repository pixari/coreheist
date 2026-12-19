/**
 * Emulated players through a real match server. Usage:
 *   node src/emulate.ts [matches=20] [endpoint]
 * Without an endpoint it starts a server in this process.
 */
import { matchServer } from './server.ts';
import { emulateMatch } from './emulated.ts';

const matches = Number(process.argv[2] ?? 20);
let endpoint = process.argv[3] ?? '';
const server = endpoint !== '' ? null : matchServer();
if (server) {
  const port = 20000 + Math.floor(Math.random() * 20000);
  await server.listen(port);
  endpoint = `ws://127.0.0.1:${port}`;
}
const started = Date.now();
const all = await Promise.all(
  Array.from({ length: matches }, (_, i) => emulateMatch(endpoint, 1000 + i * 7, i % 4 === 0 ? { dropAtTurn: 3 } : {})),
);
const ms = Date.now() - started;
const reasons = new Map<string, number>();
let problems = 0, views = 0, refused = 0, reconnects = 0, disagree = 0;
for (const [a, b] of all) {
  const key = a.result ? `${a.result.reason}${a.result.winner === null ? '' : ` (side ${a.result.winner})`}` : 'unfinished';
  reasons.set(key, (reasons.get(key) ?? 0) + 1);
  problems += a.problems.length + b.problems.length;
  views += a.views + b.views;
  refused += a.refused + b.refused;
  reconnects += Number(a.reconnected) + Number(b.reconnected);
  if (JSON.stringify(a.result) !== JSON.stringify(b.result)) disagree++;
}
console.log(`${matches} matches in parallel, ${(ms / 1000).toFixed(1)} s`);
for (const [k, n] of [...reasons].sort()) console.log(`  ${k}: ${n}`);
console.log(`views sent ${views}, intents refused ${refused}, reconnects ${reconnects}, results that differ between seats ${disagree}, protocol problems ${problems}`);
if (server) await server.gracefullyShutdown(false);
process.exit(problems || disagree ? 1 : 0);
