import { randomInt } from 'node:crypto';
import { matchMaker, Room } from '@colyseus/core';
import type { AuthContext, Client } from '@colyseus/core';
import { MAP_POOL } from '@coreheist/rules';
import type { MatchAccounts, SeatAccount } from './accounts/history.ts';
import { START_RATING } from './accounts/rating.ts';
import { pair } from './pairing.ts';
import type { Searcher } from './pairing.ts';

/** People searching at once; more than this server's matches could hold. */
const MAX_SEARCHING = 1000;

/**
 * Where players look for an opponent. Messages it sends:
 * - `searching` `{ players }` how many are searching, this one included, whenever it changes
 * - `found`     `{ match }`   the match to join, by its ID; the search is over
 */
export class QueueRoom extends Room {
  override maxClients = MAX_SEARCHING;
  override maxMessagesPerSecond = 5;
  accounts: MatchAccounts | null = null;
  /** How often it looks for pairs, in ms (tests look more often). */
  everyMs = 1000;
  readonly #searching = new Map<string, Searcher & { readonly client: Client }>();
  #told = 0;
  #pairing = false;

  override onCreate(): void {
    this.clock.setInterval(() => void this.#look(), this.everyMs);
  }

  override onAuth(_client: Client, _options: unknown, context: AuthContext): { account: SeatAccount | null } {
    const h = context.headers;
    return { account: this.accounts?.seatedBy({ origin: h.get('origin'), host: h.get('host'), cookie: h.get('cookie') }) ?? null };
  }

  override onJoin(client: Client): void {
    const { account } = client.auth as { account: SeatAccount | null };
    this.#searching.set(client.sessionId, { id: client.sessionId, client, account: account?.key ?? null, rating: account?.rating.value ?? START_RATING, since: Date.now() });
    client.send('searching', { players: this.#searching.size });
  }

  override onLeave(client: Client): void {
    this.#searching.delete(client.sessionId);
  }

  async #look(): Promise<void> {
    // Making a match takes a moment: never twice at once, or one player could be found twice.
    if (this.#pairing) return;
    this.#pairing = true;
    try {
      for (const two of pair([...this.#searching.values()], Date.now())) {
        const room = await matchMaker.createRoom('match', { map: MAP_POOL[randomInt(MAP_POOL.length)], modifier: randomInt(4) === 0 ? 'night' : 'none', found: true });
        // One may have left meanwhile: the other keeps searching, and the empty room closes by itself.
        if (!two.every((s) => this.#searching.has(s.id))) continue;
        for (const s of two) {
          this.#searching.delete(s.id);
          s.client.send('found', { match: room.roomId });
        }
      }
    } catch (e) {
      // Most likely the server is full: they keep searching.
      console.warn('queue: no match could be made:', e instanceof Error ? e.message : e);
    } finally {
      this.#pairing = false;
    }
    if (this.#told === this.#searching.size) return;
    this.#told = this.#searching.size;
    for (const s of this.#searching.values()) s.client.send('searching', { players: this.#told });
  }
}
