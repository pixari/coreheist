import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import { matchEndpoint } from './online.ts';

export interface SearchEvents {
  /** How many people are searching, this one included. */
  players(n: number): void;
  /** An opponent was found: the match to join. The search is over. */
  found(matchId: string): void;
  /** The server is gone, or never answered. */
  lost(): void;
}

/** Looks for an opponent through the server's queue, until one is found or `stop`. */
export class Search {
  readonly #events: SearchEvents;
  #room: Room | null = null;
  #over = false;

  constructor(events: SearchEvents, endpoint = matchEndpoint()) {
    this.#events = events;
    void this.#start(endpoint);
  }

  stop(): void {
    this.#over = true;
    void this.#room?.leave(true);
  }

  async #start(endpoint: string): Promise<void> {
    try {
      const room = await new Client(endpoint).joinOrCreate('queue');
      this.#room = room;
      // Stopped while connecting.
      if (this.#over) return this.stop();
      // A dropped search is not worth resuming: the place in the queue is gone.
      room.reconnection.enabled = false;
      room.onMessage('searching', (m: { players: number }) => { if (!this.#over) this.#events.players(m.players); });
      room.onMessage('found', (m: { match: string }) => {
        if (this.#over) return;
        this.stop();
        this.#events.found(m.match);
      });
      room.onLeave(() => this.#lost());
    } catch {
      this.#lost();
    }
  }

  #lost(): void {
    if (this.#over) return;
    this.#over = true;
    this.#events.lost();
  }
}
