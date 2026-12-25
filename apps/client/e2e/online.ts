/**
 * Two browsers play by link through the production server (client, notes and match server on one
 * port): one creates the match, the other opens the link on a phone and joins. Run after
 * `pnpm build`: `node e2e/online.ts`.
 */
import { chromium, devices } from 'playwright';
import type { Page } from 'playwright';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { Accounts, attachMatches } from '@coreheist/server';
import type { MatchView } from '@coreheist/rules';
import { serve } from '../server/serve.ts';

const fail = (msg: string): never => {
  throw new Error(msg);
};
const PORT = 4175;
const accounts = new Accounts({ dir: mkdtempSync(join(tmpdir(), 'coreheist-e2e-accounts-')) });
const http = serve({ accounts, staticDir: join(import.meta.dirname, '..', 'dist'), notesDir: join(tmpdir(), 'coreheist-e2e-notes'), token: 'e2e' });
const matches = await attachMatches(http, { accounts, turnSeconds: 4 });
await new Promise<void>((r) => http.listen(PORT, r));
const browser = await chromium.launch();
const errors: string[] = [];
const view = (p: Page): Promise<MatchView | null> => p.evaluate(() => (window as unknown as { coreheist?: { view(): MatchView | null } }).coreheist?.view() ?? null);
const waitFor = async (what: string, test: () => Promise<boolean>, ms = 15_000): Promise<void> => {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    if (await test()) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  fail(`timed out waiting for ${what}`);
};
try {
  const host = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const guest = await browser.newPage({ ...devices['iPhone 13'] });
  for (const p of [host, guest]) {
    p.on('pageerror', (e) => errors.push(e.message));
    // The production server sends a strict content security policy: nothing the game needs may break it.
    p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) errors.push(m.text()); });
  }
  // A visitor on a phone reads about the beta and sends feedback, which lands with the notes.
  await guest.goto(`http://localhost:${PORT}/`);
  await guest.tap('#about-btn', { timeout: 20_000 });
  await guest.tap('#about-feedback');
  await guest.tap('#feedback [data-mood="4"]');
  const words = `e2e feedback ${Date.now()}`;
  await guest.fill('#feedback-text', words);
  await guest.tap('#feedback-send');
  await guest.waitForSelector('#feedback [role="status"]', { timeout: 5000 });
  const notes = await (await fetch(`http://localhost:${PORT}/api/notes`, { headers: { authorization: 'Bearer e2e' } })).text();
  const line = notes.split('\n').find((l) => l.includes(words)) ?? fail('the feedback is not in the notes');
  const kept = JSON.parse(line) as { kind?: string; mood?: number };
  if (kept.kind !== 'feedback' || kept.mood !== 4) fail(`the feedback was kept wrong: ${line}`);

  // On the phone: an account, its ID copied, out, and in again with what was copied; then deleted.
  await guest.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const tab = (p: Page) => p.getByRole('tab', { name: 'Account' }).or(p.getByRole('button', { name: 'Account' })).first();
  await guest.goto(`http://localhost:${PORT}/`);
  await tab(guest).tap({ timeout: 20_000 });
  await guest.fill('#new-password', 'password1234');
  await guest.tap('#account-go');
  await guest.waitForSelector('#account [role="alert"] >> text=Too easy to guess');
  await guest.fill('#new-password', 'a fox in the fog');
  await guest.tap('#account-go');
  const newId = await guest.inputValue('#account-id');
  if (!/^[0-9A-Z]{4}(-[0-9A-Z]{4}){2}$/.test(newId)) fail(`not an account ID: ${newId}`);
  await guest.tap('#copy-id');
  await guest.waitForSelector('text=ID copied');
  const copied = await guest.evaluate(() => navigator.clipboard.readText());
  if (copied !== newId) fail(`copied ${copied}, not ${newId}`);
  const [file] = await Promise.all([guest.waitForEvent('download'), guest.tap('#download-id')]);
  if (file.suggestedFilename() !== 'coreheist-id.txt') fail(`downloaded ${file.suggestedFilename()}`);
  await guest.tap('#id-saved');
  const callsign = await guest.textContent('#account-name');
  await guest.reload();
  await tab(guest).tap({ timeout: 20_000 });
  await guest.waitForSelector('#account-name');
  await guest.tap('#sign-out');
  // Another browser signs in with the ID as a person would type it, and gets the same call sign.
  await host.goto(`http://localhost:${PORT}/`);
  await tab(host).click({ timeout: 20_000 });
  await host.click('#account >> text=Sign in');
  await host.fill('#login-id', copied.toLowerCase().replaceAll('-', ' '));
  await host.fill('#login-password', 'a fox in the fog');
  await host.press('#login-password', 'Enter');
  await host.waitForSelector('#account-name');
  if ((await host.textContent('#account-name')) !== callsign) fail('the call sign did not follow the account');
  await host.click('#delete-account');
  await host.fill('#delete-password', 'a fox in the fog');
  await host.click('#delete-go');
  await host.waitForSelector('#new-password');
  await guest.tap('#account >> text=Sign in');
  await guest.fill('#login-id', copied);
  await guest.fill('#login-password', 'a fox in the fog');
  await guest.tap('#account-go');
  await guest.waitForSelector('#account [role="alert"] >> text=is not right');
  console.log('accounts ok: created, copied, signed out, signed in elsewhere, deleted');

  // The phone plays the duel signed in; the computer stays a guest.
  await guest.tap('#account >> text=New account');
  await guest.fill('#new-password', 'another fox in the fog');
  await guest.tap('#account-go');
  await guest.tap('#id-saved');
  // It adds a passkey (a simulated finger), signs in with nothing else, and sets a new password without the old one.
  const cdp = await guest.context().newCDPSession(guest);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  const secondId = await guest.textContent('#account-id');
  await guest.tap('#passkeys');
  await guest.fill('#passkey-password', 'another fox in the fog');
  await guest.tap('#passkey-add');
  await guest.waitForSelector('#account >> text=Passkey 1');
  await guest.tap('#account [aria-label="Back"]');
  await guest.tap('#sign-out');
  await guest.tap('#account >> text=Sign in');
  await guest.tap('#passkey-sign-in');
  await guest.waitForSelector('#account-name');
  if ((await guest.textContent('#account-id')) !== secondId) fail('the passkey opened another account');
  await guest.tap('#change-password');
  await guest.tap('#proof-switch');
  await guest.fill('#next-password', 'a third fox in the fog');
  await guest.tap('#password-go');
  await guest.waitForSelector('text=Password changed');
  console.log('passkeys ok: added, signed in with it, set a new password with it');
  await guest.tap('#open-history');
  await guest.waitForSelector('#history >> text=No matches yet');

  await host.goto(`http://localhost:${PORT}/`);
  await host.click('#mode-friend', { timeout: 20_000 });
  await host.click('#start');
  await host.waitForSelector('#lobby .link');
  const link = await host.inputValue('#lobby .link');
  if (!link.includes('?match=')) fail(`bad link ${link}`);

  await guest.goto(link);
  await guest.waitForSelector('text=challenges you to a match', { timeout: 20_000 });
  await guest.tap('#start', { timeout: 20_000 });
  await waitFor('both views', async () => !!(await view(host)) && !!(await view(guest)));
  // Each side's face-off names the other by its call sign.
  for (const p of [host, guest]) {
    const text = (await p.locator('#intro').textContent({ timeout: 5000 }).catch(() => null)) ?? fail('no face-off online');
    if (!/[A-Z][a-z]+ [A-Z][a-z]+ \d\d.*VS.*[A-Z][a-z]+ [A-Z][a-z]+ \d\d/.test(text)) fail(`the face-off lacks the call signs: ${text}`);
  }
  for (const p of [host, guest]) await p.waitForSelector('#intro', { state: 'detached', timeout: 6000 });
  const vh = (await view(host)) ?? fail('no host view');
  const vg = (await view(guest)) ?? fail('no guest view');
  if (vh.side === vg.side) fail('both players got the same side');
  if (JSON.stringify(vh).includes('"hand"') && JSON.stringify(vg.opponent).includes('hand":[')) fail('a hand leaked');

  // Whoever plays first ends the turn by hand; the other side then gets the turn.
  const first = vh.turn.own ? host : guest;
  const second = first === host ? guest : host;
  if (first === host) await host.click('#end-turn');
  else {
    if (await guest.locator('#summary').isVisible()) await guest.locator('#summary').tap({ timeout: 1000 }).catch(() => undefined);
    await guest.tap('#end-turn');
  }
  await waitFor('the other side to get the turn', async () => !!(await view(second))?.turn.own);
  const clock = await second.textContent('#end-turn');
  if (!clock || !/\d+s/.test(clock)) fail(`no turn clock shown (${clock})`);

  // Nobody plays now: the 4-second test clock hands the turn back.
  await waitFor('the clock to end the turn', async () => !!(await view(first))?.turn.own, 12_000);

  // A quick signal from one player shows on the other's screen with the sender's call sign.
  await host.click('#signal-btn');
  await host.click('#signals >> text=Good luck');
  const bubble = (await guest.locator('#signal-shown').textContent({ timeout: 5000 }).catch(() => null)) ?? fail('the quick signal did not arrive');
  if (!/[A-Z][a-z]+ [A-Z][a-z]+ \d\d:\s*Good luck/.test(bubble)) fail(`the quick signal reads wrong: ${bubble}`);

  // The guest's network drops: the host is told how long it has to come back; the guest sees it is
  // reconnecting; when the network returns, both go back to normal.
  await guest.context().setOffline(true);
  await waitFor('the host to see the guest away', async () => /lost connection/.test((await host.textContent('#clock').catch(() => '')) ?? ''), 15_000);
  await waitFor('the guest to see it is reconnecting', async () => /reconnecting/.test((await guest.textContent('#clock').catch(() => '')) ?? ''), 15_000);
  await guest.context().setOffline(false);
  await waitFor('both back to normal', async () => !/lost connection/.test((await host.textContent('#clock').catch(() => '')) ?? '') && !/reconnecting/.test((await guest.textContent('#clock').catch(() => '')) ?? ''), 30_000);

  // The match ends; both ask for a rematch on the result screen and play again in the same room, sides swapped.
  await host.evaluate(() => (window as unknown as { coreheist: { concede: () => void } }).coreheist.concede());
  for (const p of [host, guest]) await p.waitForSelector('#result #again', { timeout: 10_000 });
  await host.click('#result #again');
  await guest.waitForSelector('#result >> text=wants a rematch', { timeout: 5000 });
  await guest.tap('#result #again');
  await waitFor('the rematch to start', async () => {
    const [a, b] = [await view(host), await view(guest)];
    return !!a && !!b && !a.result && !b.result && a.side !== vh.side && b.side !== vg.side;
  }, 10_000);
  await Promise.all([host, guest].map((p) => p.waitForSelector('#intro', { timeout: 5000 })));
  // The rematch ends too: the signed-in player finds both matches in the history, the guest is told of accounts.
  await host.evaluate(() => (window as unknown as { coreheist: { concede: () => void } }).coreheist.concede());
  for (const p of [host, guest]) await p.waitForSelector('#result #again', { timeout: 10_000 });
  if ((await host.locator('#guest-hint').count()) !== 1 || (await guest.locator('#guest-hint').count()) !== 0) fail('only a guest should read about accounts after a match');
  await guest.tap('#result >> text=Menu');
  await tab(guest).tap({ timeout: 10_000 });
  await guest.tap('#open-history');
  await guest.waitForSelector('#history li');
  const rows = await guest.locator('#history li').allTextContents();
  if (rows.length !== 2 || rows.some((r) => !/Victory.*[A-Z][a-z]+ [A-Z][a-z]+ \d\d.*They gave up/.test(r))) fail(`the history is wrong: ${rows.join(' | ')}`);
  console.log('history ok: the match and its rematch, both won, against the guest by its call sign');
  // The computer signs up too: now a match between the two is rated, and both read it before and after.
  await host.click('#result >> text=Menu');
  await tab(host).click({ timeout: 10_000 });
  await host.fill('#new-password', 'an owl on the roof');
  await host.click('#account-go');
  await host.click('#id-saved');
  await host.waitForSelector('#account-rating >> text=1000?');
  await host.getByRole('tab', { name: 'Play' }).or(host.getByRole('button', { name: 'Play' })).first().click();
  await host.click('#mode-friend');
  await host.click('#start');
  await host.waitForSelector('#lobby .link');
  await guest.goto(await host.inputValue('#lobby .link'));
  await guest.tap('#start', { timeout: 20_000 });
  await Promise.all([host, guest].map((p) => p.waitForSelector('#intro >> text=Rated match', { timeout: 15_000 })));
  for (const p of [host, guest]) await p.waitForSelector('#intro', { state: 'detached', timeout: 6000 });
  await host.evaluate(() => (window as unknown as { coreheist: { concede: () => void } }).coreheist.concede());
  await guest.waitForSelector('#rating-move >> text=+20', { timeout: 10_000 });
  await host.waitForSelector('#rating-move >> text=−20', { timeout: 10_000 });
  await guest.tap('#result >> text=Menu');
  await tab(guest).tap({ timeout: 10_000 });
  await guest.waitForSelector('#account-rating >> text=1020?');
  console.log('rating ok: told before the match, 1020 and 980 after it');
  // Both ask the game for an opponent: the first waits alone, then they find each other and play.
  await host.click('#result >> text=Menu');
  await host.click('#mode-find', { timeout: 10_000 });
  await host.click('#start');
  await host.waitForSelector('#lobby >> text=You are the only one searching', { timeout: 10_000 });
  await guest.getByRole('tab', { name: 'Play' }).or(guest.getByRole('button', { name: 'Play' })).first().tap();
  await guest.tap('#mode-find');
  await guest.tap('#start');
  await Promise.all([host, guest].map((p) => p.waitForSelector('#intro >> text=Rated match', { timeout: 20_000 })));
  if (new URL(host.url()).search || new URL(guest.url()).search) fail('a found match should have no link in the address');
  for (const p of [host, guest]) await p.waitForSelector('#intro', { state: 'detached', timeout: 6000 });
  await guest.evaluate(() => (window as unknown as { coreheist: { concede: () => void } }).coreheist.concede());
  await host.waitForSelector('#rating-move', { timeout: 10_000 });
  await guest.tap('#result >> text=Menu');
  // "New match" searches again; stopping goes home, and the queue is empty for the next one.
  await host.click('#result >> text=New match');
  await host.waitForSelector('#lobby >> text=You are the only one searching', { timeout: 10_000 });
  await host.click('#search-stop');
  await host.waitForSelector('#mode-find', { timeout: 10_000 });
  await host.click('#start');
  await host.waitForSelector('#lobby >> text=You are the only one searching', { timeout: 10_000 });
  await host.click('#search-bot');
  await host.waitForSelector('#intro', { timeout: 10_000 });
  console.log('search ok: two players found each other, a rated match; then searched again, stopped, and played the bot');
  if (errors.length) fail(`page errors: ${errors.join(' | ')}`);
  console.log('online ok: both asked for a rematch and a new match began in the same room, sides swapped');
  console.log(`online ok: link ${new URL(link).search}, host side ${vh.side}, clock "${(clock ?? '').trim()}", timer ended a turn`);
} finally {
  await browser.close();
  await matches.gracefullyShutdown(false);
  http.close();
  accounts.close();
}
