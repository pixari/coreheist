import { CLASS_IDS } from '@coreheist/rules';
import type { ClassId } from '@coreheist/rules';
import type { MatchRecord } from './runner.ts';

export interface Metrics {
  readonly matches: number;
  readonly decided: number;
  readonly capture: number;
  readonly elimination: number;
  readonly draw: number;
  readonly firstWins: number;
  readonly classWins: Readonly<Record<ClassId, number>>;
  readonly medianTurnsOfCaptures: number | null;
  readonly rejectionsPerMatch: number;
  readonly forcedEnds: number;
  readonly msPerMatch: number;
  /** Win share by bot name among decided matches (useful when two bots meet). */
  readonly botWins: Readonly<Record<string, number>>;
  /** Share of turn ends with a unit at least 5 steps from its nearest ally. */
  readonly spread: number;
  readonly leapsPerMatch: number;
  readonly terminalEndsPerMatch: number;
}

const share = (n: number, d: number): number => (d ? n / d : 0);

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2;
}

export function metrics(records: readonly MatchRecord[]): Metrics {
  const n = records.length;
  const decided = records.filter((r) => r.winner !== null);
  const classWins = {} as Record<ClassId, number>;
  for (const c of CLASS_IDS) {
    let count = 0;
    let wins = 0;
    for (const r of decided) {
      for (const side of [0, 1] as const) {
        if (!r.squads[side].includes(c)) continue;
        count++;
        if (r.winner === side) wins++;
      }
    }
    classWins[c] = share(wins, count);
  }
  const botGames: Record<string, number> = {};
  const botWon: Record<string, number> = {};
  for (const r of decided) {
    for (const side of [0, 1] as const) {
      const b = r.bots[side];
      botGames[b] = (botGames[b] ?? 0) + 1;
      if (r.winner === side) botWon[b] = (botWon[b] ?? 0) + 1;
    }
  }
  const botWins: Record<string, number> = {};
  for (const b of Object.keys(botGames)) botWins[b] = share(botWon[b] ?? 0, botGames[b] ?? 0);
  return {
    matches: n,
    decided: decided.length,
    capture: share(records.filter((r) => r.reason === 'capture').length, n),
    elimination: share(records.filter((r) => r.reason === 'elimination').length, n),
    draw: share(records.filter((r) => r.reason === 'draw').length, n),
    firstWins: share(decided.filter((r) => r.winner === r.first).length, decided.length),
    classWins,
    medianTurnsOfCaptures: median(records.filter((r) => r.reason === 'capture').map((r) => r.turns)),
    rejectionsPerMatch: share(records.reduce((a, r) => a + r.rejections, 0), n),
    forcedEnds: records.reduce((a, r) => a + r.forcedEnds, 0),
    msPerMatch: share(records.reduce((a, r) => a + r.ms, 0), n),
    botWins,
    spread: share(records.reduce((a, r) => a + r.spreadTurnEnds, 0), records.reduce((a, r) => a + r.turnEnds, 0)),
    leapsPerMatch: share(records.reduce((a, r) => a + r.leaps, 0), n),
    terminalEndsPerMatch: share(records.reduce((a, r) => a + r.terminalEnds, 0), n),
  };
}

/** Health targets from docs/roadmap.md. */
export const TARGETS = {
  decided: { min: 0.85 },
  capture: { min: 0.5 },
  firstWins: { min: 0.45, max: 0.55 },
  classWins: { min: 0.44, max: 0.56 },
  medianTurnsOfCaptures: { min: 8, max: 12 },
} as const;

const pct = (x: number): string => `${(100 * x).toFixed(1)}%`;
const mark = (ok: boolean): string => (ok ? 'ok' : 'OUT');
const within = (x: number, t: { min?: number; max?: number }): boolean => (t.min === undefined || x >= t.min) && (t.max === undefined || x <= t.max);

/** A Markdown table of the metrics against their targets. */
export function report(title: string, m: Metrics): string {
  const rows: [string, string, string, string][] = [
    ['Matches with a winner', pct(m.decided / m.matches), '≥ 85%', mark(within(m.decided / m.matches, TARGETS.decided))],
    ['Wins by capture', pct(m.capture), '≥ 50%', mark(within(m.capture, TARGETS.capture))],
    ['Wins by elimination', pct(m.elimination), '', ''],
    ['Draws', pct(m.draw), '', ''],
    ['Starting side wins', pct(m.firstWins), '45–55%', mark(within(m.firstWins, TARGETS.firstWins))],
    ...CLASS_IDS.map((c): [string, string, string, string] => [`Squads with ${c} win`, pct(m.classWins[c]), '44–56%', mark(within(m.classWins[c], TARGETS.classWins))]),
    ['Turns per player of captures, median', String(m.medianTurnsOfCaptures ?? '–'), '8–12', mark(m.medianTurnsOfCaptures !== null && within(m.medianTurnsOfCaptures, TARGETS.medianTurnsOfCaptures))],
    ['Rejected intents per match', m.rejectionsPerMatch.toFixed(2), '≈ 0', ''],
    ['Time per match', `${m.msPerMatch.toFixed(1)} ms`, '', ''],
  ];
  const bots = Object.entries(m.botWins);
  if (bots.length > 1) for (const [b, w] of bots) rows.push([`Bot "${b}" wins`, pct(w), '', '']);
  return [
    `### ${title} (${m.matches} matches)`,
    '',
    '| Metric | Value | Target | |',
    '| --- | --- | --- | --- |',
    ...rows.map((r) => `| ${r.join(' | ')} |`),
    '',
  ].join('\n');
}
