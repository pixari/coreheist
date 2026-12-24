/**
 * Quick signals: the fixed phrases players can send each other during an online match. Only these ids
 * travel; each client words them. There is no free text.
 */
export const SIGNAL_IDS = ['hello', 'luck', 'nice', 'oops', 'think', 'gg'] as const;
export type SignalId = (typeof SIGNAL_IDS)[number];

export function isSignal(s: unknown): s is SignalId {
  return typeof s === 'string' && (SIGNAL_IDS as readonly string[]).includes(s);
}
