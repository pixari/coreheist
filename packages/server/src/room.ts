import { randomInt } from 'node:crypto';
import { Room } from '@colyseus/core';
import type { Client } from '@colyseus/core';
import { isGenerated, MAP_POOL, MAPS } from '@coreheist/rules';
import type { Intent, Modifier, Side } from '@coreheist/rules';
import { MatchHost } from './host.ts';
import type { Loadout } from './host.ts';
import type { RecordingSink } from './recordings.ts';

/** The commit this server runs, for recordings (Coolify passes SOURCE_COMMIT). */
const BUILD = process.env['SOURCE_COMMIT'] || process.env['BUILD'] || 'unknown';

/** Seconds a dropped player has to come back before the seat is given up. */
export const RECONNECT_SECONDS = 120;

/** Seconds per turn; when they run out the turn ends as it stands (owner's decision, 2026-12-19). */
export const TURN_SECONDS = 30;

/**
 * Messages the server sends:
 * - `seat`     `{ side, map, modifier }` once, on joining
 * - `lobby`    `{ seats, ready }` while the match has not started
 * - `view`     the seat's `MatchView`, after every change
 * - `refused`  `{ error }` when a setup or an intent is rejected
 * - `opponent` `{ connected }` when the other seat drops, comes back or leaves
 * - `clock`    `{ side, ms }` when a turn starts: the time that turn has left
 */
export class MatchRoom extends Room {
  override maxClients = 2;
  /** Seconds per turn; a subclass may change it (tests use a short one). */
  turnSeconds = TURN_SECONDS;
  /** Where finished (and abandoned) matches are recorded; none by default. */
  record: RecordingSink | null = null;
  #startedAt: string | null = null;
  #recorded = false;
  #host!: MatchHost;
  #turnKey: string | null = null;
  #turnTimer: { clear(): void } | null = null;
  #turnEndsAt = 0;
  readonly #seats = new Map<string, Side>();
  readonly #present: [boolean, boolean] = [false, false];

  override onCreate(options: { map?: string; modifier?: string } = {}): void {
    const maps = [...Object.keys(MAPS), ...MAP_POOL];
    const asked = options.map;
    const map = asked && (asked in MAPS || isGenerated(asked)) ? asked : (maps[randomInt(maps.length)] ?? 'alpha');
    const modifier: Modifier = options.modifier === 'night' ? 'night' : 'none';
    this.#host = new MatchHost(map, randomInt(2 ** 31), modifier);
    this.setMetadata({ map, modifier });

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
    client.send('seat', { side, map: this.#host.map, modifier: this.#host.modifier });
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
    client.send('seat', { side, map: this.#host.map, modifier: this.#host.modifier });
    this.#sendTo(client, side);
    const turn = this.#host.turn;
    if (turn !== null) client.send('clock', { side: turn, ms: Math.max(0, this.#turnEndsAt - Date.now()) });
  }

  override onDispose(): void {
    this.#turnTimer?.clear();
    this.#saveRecording();
  }

  /** Records the match once: when it ends, or when the room closes on an unfinished one. */
  #saveRecording(): void {
    const recording = this.#host.recording();
    if (this.#recorded || !this.record || !recording || !this.#startedAt) return;
    this.#recorded = true;
    this.record({ id: this.roomId, mode: 'online', build: BUILD, startedAt: this.#startedAt, endedAt: new Date().toISOString(), recording });
  }

  override onLeave(client: Client): void {
    const side = this.#seats.get(client.sessionId);
    if (side === undefined) return;
    this.#present[side] = false;
    this.#tellOther(side, false);
  }

  /** Each seat gets its own view; before the start, the lobby state. A new turn starts the clock. */
  #publish(): void {
    if (this.#host.started && !this.#startedAt) this.#startedAt = new Date().toISOString();
    if (this.#host.result) this.#saveRecording();
    for (const client of this.clients) {
      const side = this.#seats.get(client.sessionId);
      if (side !== undefined) this.#sendTo(client, side);
    }
    const key = this.#host.turnKey;
    if (key === this.#turnKey) return;
    this.#turnKey = key;
    this.#turnTimer?.clear();
    this.#turnTimer = null;
    const side = this.#host.turn;
    if (side === null) return;
    const ms = this.turnSeconds * 1000;
    this.#turnEndsAt = Date.now() + ms;
    this.#turnTimer = this.clock.setTimeout(() => {
      this.#turnTimer = null;
      if (this.#host.turnKey !== key) return;
      this.#host.timeOut(side);
      this.#publish();
    }, ms);
    this.broadcast('clock', { side, ms });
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
