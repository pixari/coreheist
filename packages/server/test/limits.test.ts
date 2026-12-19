import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { clientAddress, RateLimiter } from '../src/limits.ts';

describe('rate limiter', () => {
  it('Allows a burst, then refills over time, per key', () => {
    let t = 0;
    const l = new RateLimiter(2, 1, () => t);
    expect([l.take('a'), l.take('a'), l.take('a')]).toEqual([true, true, false]);
    expect(l.take('b')).toBe(true);
    t = 1000;
    expect([l.take('a'), l.take('a')]).toEqual([true, false]);
  });
});

describe('client address', () => {
  const req = (fwd: string | undefined): IncomingMessage =>
    ({ headers: fwd === undefined ? {} : { 'x-forwarded-for': fwd }, socket: { remoteAddress: '10.0.0.1' } }) as unknown as IncomingMessage;
  it('Trusts only the last forwarded entry, and only behind a proxy', () => {
    expect(clientAddress(req('6.6.6.6, 1.2.3.4'), true)).toBe('1.2.3.4');
    expect(clientAddress(req('6.6.6.6, 1.2.3.4'), false)).toBe('10.0.0.1');
    expect(clientAddress(req(undefined), true)).toBe('10.0.0.1');
  });
});
