/**
 * Short vibrations for the big moments, on phones that have them (Android browsers; iPhones ignore the
 * call). They follow the sound effects switch: with effects off, nothing buzzes either.
 */
import type { Sound } from './audio.ts';

const PATTERNS: Partial<Readonly<Record<Sound, number | readonly number[]>>> = {
  turn: 25,
  critical: 45,
  down: [30, 50, 30],
  mine: [70, 40, 30],
  alarm: [60, 50, 60, 50, 60],
  pickup: [20, 30, 40],
  win: [40, 60, 40, 60, 90],
  lose: [120],
  signal: 15,
};

export function buzz(sound: Sound, on: boolean): void {
  const pattern = PATTERNS[sound];
  if (!on || pattern === undefined || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern as number | number[]);
  } catch {
    // Some browsers refuse before a tap; a missed buzz is fine.
  }
}
