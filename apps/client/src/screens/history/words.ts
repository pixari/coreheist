import type { PastMatch } from '../../match/history.ts';

/** How a match ended, from the player's side. */
export function howItEnded({ reason, outcome }: Pick<PastMatch, 'reason' | 'outcome'>): string {
  const won = outcome === 'win';
  if (reason === 'capture') return won ? 'You stole the core' : 'Your core was stolen';
  if (reason === 'elimination') return won ? 'Enemy squad down' : 'Your squad went down';
  if (reason === 'forfeit') return won ? 'They gave up' : 'You gave up';
  return 'Nobody won';
}

export function opponentName({ kind, name }: PastMatch['opponent']): string {
  if (kind === 'bot') return 'The bot';
  if (kind === 'deleted') return 'Deleted player';
  return name ?? 'Guest';
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "5 min ago", then hours, then the date. */
export function when(at: number, now: number): string {
  const ago = now - at;
  if (ago < MINUTE) return 'Just now';
  if (ago < HOUR) return `${Math.floor(ago / MINUTE)} min ago`;
  if (ago < DAY) return `${Math.floor(ago / HOUR)} h ago`;
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(at);
}
