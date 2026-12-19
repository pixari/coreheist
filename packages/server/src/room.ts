import { randomInt } from 'node:crypto';
import { Room } from '@colyseus/core';
import type { Client } from '@colyseus/core';
import { MAPS } from '@coreheist/rules';
import type { Intent, Side } from '@coreheist/rules';
import { MatchHost } from './host.ts';
import type { Loadout } from './host.ts';

/** Seconds a dropped player has to come back before the seat is given up. */
export const RECONNECT_SECONDS = 120;

/**
 * Messages the server sends:
 * - `seat`     `{ side, map }` once, on joining
 * - `lobby`    `{ seats, ready }` while the match has not started
 * - `view`     the seat's `MatchView`, after every change
 * - `refused`  `{ error }` when a setup or an intent is rejected
 * - `opponent` `{ connected }` when the other seat drops, comes back or leaves
 */
export class MatchRoom extends Room {
  override maxClients = 2;
  #host!: MatchHost;
  readonly #seats = new Map<string, Side>();
  readonly #present: [boolean, boolean] = [false, false];

  override onCreate(options: { map?: string } = {}): void {
    const maps = Object.keys(MAPS);
    const map = options.map && maps.includes(options.map) ? options.map : (maps[randomInt(maps.length)] ?? 'alpha');
    this.#host = new MatchHost(map, randomInt(2 ** 31));
    this.setMetadata({ map });

    this.onMessage('setup', (client: Client, loadout: Loadout) => {
      const side = this.#seats.get(client.sessionId);
      if (side === undefined) return;
      const r = this.#host.setup(side, loadout);
      if (!r.ok) client.send('refused', { error: r.error });
      this.#publish();
    });

    this.onMessage('intent', (client: Client, intent: Intent) => {
      const side = this.#seats.get(client.sessionId);
      if (side === undefined) return;
      const r = this.#host.submit(side, intent);
      if (!r.ok) {
        client.send('refused', { error: r.error });
        return;
      }
      this.#publish();
    });
  }

  override onJoin(client: Client): void {
    const side: Side = this.#present[0] || [...this.#seats.values()].includes(0) ? 1 : 0;
    this.#seats.set(client.sessionId, side);
    this.#present[side] = true;
    client.send('seat', { side, map: this.#host.map });
    this.#publish();
  }

  override onDrop(client: Client): void {
    const side = this.#seats.get(client.sessionId);
    if (side === undefined) return;
    this.#present[side] = false;
    this.#tellOther(side, false);
    if (!this.#host.result) this.allowReconnection(client, RECONNECT_SECONDS);
  }

  override onReconnect(client: Client): void {
    const side = this.#seats.get(client.sessionId);
    if (side === undefined) return;
    this.#present[side] = true;
    this.#tellOther(side, true);
    client.send('seat', { side, map: this.#host.map });
    this.#sendTo(client, side);
  }

  override onLeave(client: Client): void {
    const side = this.#seats.get(client.sessionId);
    if (side === undefined) return;
    this.#present[side] = false;
    this.#tellOther(side, false);
  }

  /** Each seat gets its own view; before the start, the lobby state. */
  #publish(): void {
    for (const client of this.clients) {
      const side = this.#seats.get(client.sessionId);
      if (side !== undefined) this.#sendTo(client, side);
    }
  }

  #sendTo(client: Client, side: Side): void {
    const v = this.#host.view(side);
    if (v) client.send('view', v);
    else client.send('lobby', { seats: this.#seats.size, ready: [this.#host.ready(0), this.#host.ready(1)] });
  }

  #tellOther(side: Side, connected: boolean): void {
    for (const c of this.clients) if (this.#seats.get(c.sessionId) === 1 - side) c.send('opponent', { connected });
  }
}
