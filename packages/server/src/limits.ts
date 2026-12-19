import type { IncomingMessage } from 'node:http';

/**
 * A token bucket per key (an address): `capacity` requests at once, then `perSecond` more each
 * second. Buckets that are full again are dropped, so the map stays small.
 */
export class RateLimiter {
  readonly #buckets = new Map<string, { tokens: number; at: number }>();

  readonly capacity: number;
  readonly perSecond: number;
  readonly now: () => number;

  constructor(capacity: number, perSecond: number, now: () => number = Date.now) {
    this.capacity = capacity;
    this.perSecond = perSecond;
    this.now = now;
  }

  /** True if `key` may make one more request now (and counts it). */
  take(key: string): boolean {
    const t = this.now();
    const b = this.#buckets.get(key) ?? { tokens: this.capacity, at: t };
    b.tokens = Math.min(this.capacity, b.tokens + ((t - b.at) / 1000) * this.perSecond);
    b.at = t;
    if (b.tokens < 1) {
      this.#buckets.set(key, b);
      return false;
    }
    b.tokens -= 1;
    this.#buckets.set(key, b);
    if (this.#buckets.size > 10_000) this.#prune(t);
    return true;
  }

  #prune(t: number): void {
    for (const [k, b] of this.#buckets) {
      if (b.tokens + ((t - b.at) / 1000) * this.perSecond >= this.capacity) this.#buckets.delete(k);
    }
  }
}

/**
 * The address a request comes from. Behind a proxy (Coolify's), the socket is the proxy: the
 * client is the last address the proxy appended to `x-forwarded-for`. Earlier entries are the
 * client's own words and are not trusted.
 */
export function clientAddress(req: IncomingMessage, behindProxy: boolean): string {
  if (behindProxy) {
    const fwd = req.headers['x-forwarded-for'];
    const last = (Array.isArray(fwd) ? fwd.join(',') : (fwd ?? '')).split(',').map((s) => s.trim()).filter(Boolean).pop();
    if (last) return last;
  }
  return req.socket.remoteAddress ?? 'unknown';
}
