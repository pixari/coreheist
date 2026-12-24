import { describe, expect, it } from 'vitest';
import { callsign, CALLSIGN_COUNT, isCallsign } from '../src/index.ts';

describe('call signs', () => {
  it('makes a valid, distinct call sign for every number', () => {
    const seen = new Set<string>();
    for (let n = 0; n < CALLSIGN_COUNT; n++) {
      const s = callsign(n);
      expect(isCallsign(s)).toBe(true);
      seen.add(s);
    }
    expect(seen.size).toBe(CALLSIGN_COUNT);
  });

  it('wraps any integer into the list', () => {
    expect(callsign(-1)).toBe(callsign(CALLSIGN_COUNT - 1));
    expect(callsign(CALLSIGN_COUNT + 5)).toBe(callsign(5));
  });

  it('refuses anything typed by hand', () => {
    for (const s of ['', 'Silent Fox', 'Silent Fox 7', 'silent fox 27', 'Silent Fox 27 ', 'Evil Name 27', 'Silent Fox 100', 42, null, '<b>Silent</b> Fox 27']) {
      expect(isCallsign(s)).toBe(false);
    }
    expect(isCallsign('Silent Fox 27')).toBe(true);
  });
});
