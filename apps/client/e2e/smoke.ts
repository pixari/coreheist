/**
 * Browser smoke test: builds nothing, serves `dist/` with Vite's preview server, starts a random
 * match in headless Chromium, moves a unit, ends the turn, and waits for the bot to hand back.
 * Run after `pnpm build`: `pnpm e2e`.
 */
import { chromium } from 'playwright';
import { preview } from 'vite';
import type { MatchView } from '@coreheist/rules';

declare global {
  interface Window {
    coreheist?: { view: () => MatchView | null; click: (x: number, y: number) => void; endTurn: () => void; backend: () => string };
  }
}

const fail = (msg: string): never => {
  throw new Error(msg);
};

const server = await preview({ preview: { port: 4174, strictPort: true }, logLevel: 'warn' });
const browser = await chromium.launch();
const errors: string[] = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:4174/');
  await page.click('#start', { timeout: 20_000 });
  const view = (): Promise<MatchView> => page.evaluate(() => window.coreheist?.view() as MatchView);
  const waitOwnTurn = async (): Promise<MatchView> => {
    for (let i = 0; i < 200; i++) {
      const v = await view();
      if (v.turn.own || v.result) return v;
      await page.waitForTimeout(200);
    }
    return fail('the bot never handed the turn back');
  };

  let v = await waitOwnTurn();
  const start = v.turn.number[v.side];
  const u = v.units.find((x) => x.pos) ?? fail('no unit on the board');
  const from = u.pos ?? fail('unit has no position');
  await page.evaluate(([x, y]) => window.coreheist?.click(x as number, y as number), [from.x, from.y]);
  // Click the first highlighted move: the tile one step towards the enemy side, or any reachable one.
  const moved = await page.evaluate(() => {
    const before = window.coreheist?.view();
    const unit = before?.units.find((x) => x.pos);
    if (!before || !unit?.pos) return false;
    for (const dx of [1, 2, 0, -1]) {
      for (const dy of [0, 1, -1, 2, -2]) {
        if (!dx && !dy) continue;
        window.coreheist?.click(unit.pos.x + dx, unit.pos.y + dy);
        const after = window.coreheist?.view()?.units.find((x) => x.id === unit.id);
        if (after?.pos && (after.pos.x !== unit.pos.x || after.pos.y !== unit.pos.y)) return true;
        window.coreheist?.click(unit.pos.x, unit.pos.y);
      }
    }
    return false;
  });
  if (!moved) fail('could not move a unit');
  await page.evaluate(() => window.coreheist?.endTurn());
  v = await waitOwnTurn();
  if (!v.result && v.turn.number[v.side] !== start + 1) fail(`expected own turn ${start + 1}, got ${v.turn.number[v.side]}`);
  await page.click('#note-btn');
  await page.fill('#note-text', 'smoke test remark');
  await page.click('#remark .primary');
  await page.waitForFunction(() => (localStorage.getItem('coreheist.notes') ?? '').includes('smoke test remark'), undefined, { timeout: 5000 });
  const backend = await page.evaluate(() => window.coreheist?.backend());
  if (errors.length) fail(`page errors: ${errors.join(' | ')}`);
  console.log(`smoke ok: renderer ${backend}, own turn ${v.turn.number[v.side]}, ${v.events.length} events seen`);
} finally {
  await browser.close();
  await new Promise<void>((r) => server.httpServer.close(() => r()));
}
