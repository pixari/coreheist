import { createHash, createHmac } from 'node:crypto';
import type { AccountCounts, MatchCounts, Played } from '@coreheist/server';

const DAY_MS = 86_400_000;
/** Days in the page's table; the totals count everything. */
const DAYS_SHOWN = 30;
const NONE: Played = { started: 0, finished: 0 };

export interface StatsDay extends MatchCounts {
  /** UTC, YYYY-MM-DD. */
  readonly day: string;
  readonly newAccounts: number;
}

export interface Stats {
  readonly bot: Played;
  readonly online: Played;
  /** Null when the accounts cannot be opened. */
  readonly accounts: Omit<AccountCounts, 'created'> | null;
  /** Every day from the first with anything to today, newest first. */
  readonly days: readonly StatsDay[];
}

const add = (a: Played, b: Played): Played => ({ started: a.started + b.started, finished: a.finished + b.finished });

/** Joins the counts of matches and accounts into one row per day. */
export function toStats(matches: ReadonlyMap<string, MatchCounts>, accounts: AccountCounts | null, now: number): Stats {
  const today = new Date(now).toISOString().slice(0, 10);
  const first = [...matches.keys(), ...(accounts?.created.keys() ?? [])].sort()[0] ?? today;
  const days: StatsDay[] = [];
  for (let t = Date.parse(today); t >= Date.parse(first); t -= DAY_MS) {
    const day = new Date(t).toISOString().slice(0, 10);
    const m = matches.get(day);
    days.push({ day, bot: m?.bot ?? NONE, online: m?.online ?? NONE, newAccounts: accounts?.created.get(day) ?? 0 });
  }
  return {
    bot: days.reduce((sum, d) => add(sum, d.bot), NONE),
    online: days.reduce((sum, d) => add(sum, d.online), NONE),
    accounts: accounts && { total: accounts.total, playedOnce: accounts.playedOnce, playedTwice: accounts.playedTwice },
    days,
  };
}

/** What the page's cookie holds: proof of having had the token, not the token. */
export const statsPass = (token: string): string => createHmac('sha256', token).update('coreheist stats page').digest('base64url');

const STYLE = `
:root{color-scheme:dark}
body{margin:0 auto;max-width:44rem;padding:1.25rem 1rem 3rem;background:#0b1016;color:#e8eef4;font:16px/1.45 system-ui,sans-serif}
h1{font-size:1.4rem;margin:0 0 1rem}
h2{font-size:1rem;margin:2rem 0 .5rem}
dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));gap:.6rem;margin:0}
dl div{background:#151d27;border-radius:.5rem;padding:.75rem}
dt{color:#a3b1bf;font-size:.85rem}
dd{margin:0;font-size:1.6rem;font-weight:600}
dd small{display:block;color:#a3b1bf;font-size:.85rem;font-weight:400}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{padding:.45rem .2rem;text-align:right;border-bottom:1px solid #26313d}
th{color:#a3b1bf;font-size:.75rem;font-weight:500;vertical-align:bottom}
th:first-child,td:first-child{text-align:left;white-space:nowrap}
.none{color:#8494a3}
p{color:#a3b1bf;font-size:.9rem}
.error{color:#ff9d8a}
label{display:block;margin-bottom:.4rem}
input,button{box-sizing:border-box;width:100%;min-height:2.75rem;font:inherit;border-radius:.4rem;border:1px solid #4a5a6a;padding:.5rem .7rem}
input{background:#151d27;color:inherit}
button{margin-top:.7rem;background:#ffa63d;border-color:#ffa63d;color:#1a1208;font-weight:600}
`;

/** No script, and no style but the page's own. */
export const STATS_CSP =
  `default-src 'none'; style-src 'sha256-${createHash('sha256').update(STYLE).digest('base64')}'; ` +
  "form-action 'self'; base-uri 'none'; frame-ancestors 'none'";

const dayName = (day: string): string => new Date(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const page = (body: string): string =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>CoreHeist statistics</title><style>${STYLE}</style></head><body><h1>CoreHeist statistics</h1>${body}</body></html>`;

/** Asks for the token. `problem` is shown above the form. */
export function statsLogin(problem = ''): string {
  return page(
    `${problem && `<p class="error" role="alert">${problem}</p>`}<form method="post" action="/stats"><label for="key">Notes token</label><input id="key" name="key" type="password" autocomplete="current-password" required autofocus><button>Show the statistics</button></form>`,
  );
}

export function statsPage(s: Stats): string {
  const tile = (name: string, value: number, detail: string): string => `<div><dt>${name}</dt><dd>${value}<small>${detail}</small></dd></div>`;
  const cell = (n: number): string => (n ? `<td>${n}</td>` : '<td class="none">0</td>');
  const row = (d: StatsDay): string =>
    `<tr><td>${dayName(d.day)}</td>${[d.bot.started, d.bot.finished, d.online.started, d.online.finished].map(cell).join('')}${s.accounts ? cell(d.newAccounts) : '<td class="none">?</td>'}</tr>`;
  const accounts = s.accounts
    ? tile('Accounts', s.accounts.total, 'existing now') + tile('Played', s.accounts.playedOnce, 'accounts with 1 finished match or more') + tile('Came back', s.accounts.playedTwice, 'accounts with 2 finished matches or more')
    : '';
  return page(
    `<dl>${tile('Against the bot', s.bot.started, `${s.bot.finished} finished`)}${tile('Online', s.online.started, `${s.online.finished} finished`)}${accounts}</dl>` +
      (s.accounts ? '' : '<p class="error">The accounts cannot be read right now.</p>') +
      `<h2>Last ${DAYS_SHOWN} days</h2><table><thead><tr><th scope="col">Day (UTC)</th><th scope="col">Bot started</th><th scope="col">Bot finished</th><th scope="col">Online started</th><th scope="col">Online finished</th><th scope="col">New accounts</th></tr></thead><tbody>${s.days.slice(0, DAYS_SHOWN).map(row).join('')}</tbody></table>` +
      '<p>A match counts on the day it ended or was left, from the first move against the bot. Giving up counts as finished. Tests and your own matches are included. Guests cannot be told apart: the visitors who play are in Umami, under the events match-started and match-finished.</p>',
  );
}
