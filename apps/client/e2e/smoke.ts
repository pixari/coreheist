/**
 * Browser smoke test: builds nothing, serves `dist/` with Vite's preview server, starts a random
 * match in headless Chromium, moves a unit, ends the turn, and waits for the bot to hand back.
 * Then it plays the same on a phone, with taps only, and checks no control is off screen.
 * Run after `pnpm build`: `pnpm e2e`.
 */
import { chromium, devices } from 'playwright';
import { preview } from 'vite';
import type { MatchView } from '@coreheist/rules';

declare global {
  interface Window {
    coreheist?: {
      view: () => MatchView | null;
      click: (x: number, y: number) => void;
      endTurn: () => void;
      concede: () => void;
      backend: () => string;
      distance: () => number;
      screenOf: (x: number, y: number) => { x: number; y: number };
    };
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
  // The face-off: both names, then a click lets the board through.
  const intro = await page.waitForSelector('#intro', { timeout: 10_000 });
  if (!/VS/.test((await intro.textContent()) ?? '') || !/Bot/.test((await intro.textContent()) ?? '')) fail('the face-off does not name both sides');
  await page.locator('#intro').click({ timeout: 1500 }).catch(() => undefined);
  await page.waitForSelector('#intro', { state: 'detached', timeout: 4000 });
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
  await page.click('#menu-btn');
  await page.click('#note-btn');
  await page.fill('#note-text', 'smoke test remark');
  await page.click('#remark-save');
  await page.waitForFunction(() => (localStorage.getItem('coreheist.notes') ?? '').includes('smoke test remark'), undefined, { timeout: 5000 });
  // The camera turns with the keyboard and with a mouse or trackpad drag.
  const board = page.locator('#board');
  const shot = async (): Promise<string> => (await board.screenshot()).toString('base64');
  const still = await shot();
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(400);
  if ((await shot()) === still) fail('the left arrow did not turn the board');
  await page.keyboard.press('r');
  await page.waitForTimeout(400);
  const reset = await shot();
  const box = await board.boundingBox();
  if (!box) throw new Error('no board');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 3, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  if ((await shot()) === reset) fail('dragging did not turn the board');
  // A swipe back does not leave a running match; the menu does, and the menu remembers the squad.
  const squad = await page.locator('#home').count();
  if (squad !== 0) fail('the menu is still shown during the match');
  await page.goBack();
  await page.waitForTimeout(300);
  if (!(await page.evaluate(() => !!window.coreheist?.view()))) fail('going back left the match');
  await page.click('#menu-btn');
  await page.click('#leave-btn');
  await page.waitForSelector('#home', { timeout: 5000 });
  if (await page.evaluate(() => window.coreheist?.view() !== null)) fail('the match is still running after leaving it');
  const saved = await page.evaluate(() => localStorage.getItem('coreheist.choices'));
  await page.reload();
  await page.waitForSelector('#home');
  if ((await page.evaluate(() => localStorage.getItem('coreheist.choices'))) !== saved) fail('the squad and deck were not remembered');
  await page.click('#home [aria-label="Edit deck"]');
  await page.waitForSelector('#loadout');
  await page.goBack();
  await page.waitForSelector('#home');
  const backend = await page.evaluate(() => window.coreheist?.backend());
  if (errors.length) fail(`page errors: ${errors.join(' | ')}`);
  console.log(`smoke ok: renderer ${backend}, own turn ${v.turn.number[v.side]}, ${v.events.length} events seen`);

  // The same on a phone held upright, by touch only.
  const phone = await browser.newPage({ ...devices['iPhone 13'] });
  phone.on('pageerror', (e) => errors.push(e.message));
  await phone.goto('http://localhost:4174/');
  await phone.tap('#start', { timeout: 20_000 });
  // Left alone, the face-off goes by itself.
  await phone.waitForSelector('#intro', { state: 'detached', timeout: 6000 });
  const pview = (): Promise<MatchView> => phone.evaluate(() => window.coreheist?.view() as MatchView);
  // The bot's turn is animated; on a slow CI machine it can take a while.
  for (let i = 0; i < 600 && !(await pview()).turn.own; i++) await phone.waitForTimeout(200);
  if (!(await pview()).turn.own) fail('the phone never got its turn');
  // A person closes the turn summary before playing; it covers part of the board.
  // It also goes away by itself, so it may be gone before the tap lands.
  if (await phone.locator('#summary').isVisible()) await phone.locator('#summary').tap({ timeout: 1000 }).catch(() => undefined);
  const size = phone.viewportSize() ?? fail('no viewport');
  for (const sel of ['#end-turn', '#menu-btn', '#hand button', '#squad button']) {
    const box = (await phone.locator(sel).first().boundingBox()) ?? fail(`${sel} is not shown on a phone`);
    if (box.x < 0 || box.y < 0 || box.x + box.width > size.width + 1 || box.y + box.height > size.height + 1) fail(`${sel} is off screen on a phone`);
  }
  const tapTile = async (x: number, y: number): Promise<void> => {
    const at = await phone.evaluate(([px, py]) => window.coreheist?.screenOf(px as number, py as number), [x, y]);
    if (at) await phone.touchscreen.tap(at.x, at.y);
  };
  const pv = await pview();
  const unit = pv.units.find((x) => x.pos) ?? fail('no unit on the phone board');
  const at = unit.pos ?? fail('unit has no position');
  let tapped = false;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    // The turn summary can appear a moment after the turn starts and cover the board: close it.
    if (await phone.locator('#summary').isVisible()) await phone.locator('#summary').tap({ timeout: 1000 }).catch(() => undefined);
    await tapTile(at.x, at.y);
    // The first tap on a destination shows the path; the second one moves.
    await tapTile(at.x + dx, at.y + dy);
    const shown = (await phone.textContent('#hint')) ?? '';
    if (!shown.includes('Tap again')) { await tapTile(at.x, at.y); continue; }
    const still = (await pview()).units.find((x) => x.id === unit.id)?.pos;
    if (still && (still.x !== at.x || still.y !== at.y)) fail('one tap moved the unit: it should only show the path');
    await tapTile(at.x + dx, at.y + dy);
    const now = (await pview()).units.find((x) => x.id === unit.id)?.pos;
    if (now && (now.x !== at.x || now.y !== at.y)) { tapped = true; break; }
    await tapTile(at.x, at.y);
  }
  if (!tapped) fail('could not move a unit by tapping');
  // Two fingers spread apart zoom the board in.
  const cdp = await phone.context().newCDPSession(phone);
  const distance = (): Promise<number> => phone.evaluate(() => window.coreheist?.distance() ?? 0);
  const before = await distance();
  const cx = size.width / 2;
  const cy = size.height * 0.4;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', d: number) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }],
  });
  await touch('touchStart', 20);
  for (let d = 30; d <= 120; d += 10) await touch('touchMove', d);
  await touch('touchEnd', 0);
  await phone.waitForTimeout(600);
  const after = await distance();
  if (!(after < before - 0.5)) fail(`a pinch did not zoom the board on a phone (${before.toFixed(1)} -> ${after.toFixed(1)})`);
  await phone.tap('#end-turn');
  for (let i = 0; i < 200 && !(await pview()).turn.own && !(await pview()).result; i++) await phone.waitForTimeout(200);
  if (errors.length) fail(`page errors: ${errors.join(' | ')}`);
  console.log('smoke ok on a phone: previewed and confirmed a move by two taps, ended the turn');
  // Pages left open keep rendering the board and playing music: on a slow CI machine that starves the next page.
  await phone.close();
  await page.close();

  // A small phone and a phone held sideways: every control of the match is on screen and big enough.
  for (const name of ['iPhone SE', 'iPhone 13 landscape'] as const) {
    const small = await browser.newPage({ ...devices[name] });
    small.on('pageerror', (e) => errors.push(e.message));
    await small.goto('http://localhost:4174/');
    await small.waitForSelector('#start');
    // The home's top block: the logo, the tagline, the feedback link and the first section stay apart.
    const crowded = await small.evaluate(() => {
      const header = document.querySelector('#app h1')?.closest('header');
      const under = header?.nextElementSibling;
      const next = under?.nextElementSibling?.firstElementChild;
      const parts = [header, ...(under ? [...under.children] : []), next].filter((e): e is Element => !!e);
      const boxes = parts.map((e) => ({ name: e.textContent?.trim().slice(0, 16) ?? e.tagName, r: e.getBoundingClientRect() }));
      const out: string[] = [];
      for (const [i, a] of boxes.entries()) {
        if (a.r.right > innerWidth + 1) out.push(`${a.name} runs past the edge`);
        for (const b of boxes.slice(i + 1)) {
          if (a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) out.push(`${a.name} overlaps ${b.name}`);
        }
      }
      return parts.length >= 4 ? out : [`home top block not found (${parts.length} parts)`];
    });
    if (crowded.length) fail(`${name} home: ${crowded.join('; ')}`);
    await small.tap('#start', { timeout: 20_000 });
    await small.waitForSelector('#end-turn');
    await small.waitForSelector('#intro', { state: 'detached', timeout: 6000 });
    const box = small.viewportSize() ?? fail('no viewport');
    const bad = await small.evaluate(({ w, h }) => [...document.querySelectorAll('#hud button')].flatMap((b) => {
      const r = b.getBoundingClientRect();
      if (r.width === 0) return [];
      const where = `${b.id || b.textContent?.trim().slice(0, 12)} ${Math.round(r.width)}x${Math.round(r.height)} at ${Math.round(r.left)},${Math.round(r.top)}`;
      return r.left < -1 || r.top < -1 || r.right > w + 1 || r.bottom > h + 1 ? [`off screen: ${where}`] : r.width < 40 || r.height < 40 ? [`too small: ${where}`] : [];
    }), { w: box.width, h: box.height });
    if (bad.length) fail(`${name}: ${bad.join('; ')}`);
    await small.close();
  }
  console.log('smoke ok on a small phone and sideways: home top block apart, every match control on screen and at least 40 px');
} finally {
  await browser.close();
  await new Promise<void>((r) => server.httpServer.close(() => r()));
}
