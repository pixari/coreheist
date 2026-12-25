import { randomInt } from 'node:crypto';
import { Room } from '@colyseus/core';
import type { AuthContext, Client } from '@colyseus/core';
import { isCallsign, isCatalogMap, isGenerated, isSignal, MAP_POOL, MAPS } from '@coreheist/rules';
import type { Intent, Modifier, Side } from '@coreheist/rules';
import { MatchHost } from './host.ts';
import type { Loadout } from './host.ts';
import type { RecordingSink } from './recordings.ts';
import type { Counts, MatchAccounts, PlayedSeat, SeatAccount } from './accounts/history.ts';
import type { Rating } from './accounts/rating.ts';

/** The commit this server runs, for recordings (Coolify passes SOURCE_COMMIT). */
const BUILD = process.env['SOURCE_COMMIT'] || process.env['BUILD'] || 'unknown';

/** Seconds a dropped player has to come back before the seat is given up, in the lobby. */
export const RECONNECT_SECONDS = 120;

/**
 * Seconds a player may be disconnected during a match, in total (owner's decision, 2026-12-19):
 * while away their turn clock stops, so no turn is lost; when the budget runs out they lose by forfeit.
 */
export const DISCONNECT_SECONDS = 120;

/** Messages per second a client may send; past it the server drops the connection (as a disconnect). */
export const MAX_MESSAGES_PER_SECOND = 30;

/** Matches open at once on this server; more are refused until some end. */
export const MAX_ROOMS = 500;
let openRooms = 0;

/** The shortest gap between two quick signals from one seat. */
export const SIGNAL_GAP_MS = 3000;

/** A match found by the queue starts within this long, or closes. */
export const START_SECONDS = 15;

/** Seconds per turn; when they run out the turn ends as it stands (owner's decision, 2026-12-19). */
export const TURN_SECONDS = 30;

/**
 * Messages the server sends:
 * - `seat`     `{ side, map, modifier, found }` once, on joining; `found` when the queue made the match
 * - `lobby`    `{ seats, ready }` while the match has not started
 * - `view`     the seat's `MatchView`, after every change
 * - `refused`  `{ error }` when a setup or an intent is rejected
 * - `opponent` `{ connected, awayMs? }` when the other seat drops, comes back or leaves; `awayMs` is
 *              how long it has left to come back before it loses
 * - `clock`    `{ side, ms, paused? }` when a turn starts, stops or resumes: the time that turn has left
 * - `players`  `{ names, ratings, counts }` by side, the call signs (null until that seat has sent a valid one) and
 *              the ratings (null for a guest); `counts` says whether the match is rated
 * - `rated`    `{ moves }` after a rated match: how each side's rating moved
 * - `noshow`   a found match will not start: the other player left or never came; the room closes
 * - `rematch`  `{ asked, started? }` after the end: which sides asked to play again; `started` when both
 *              did and a new match began in this room, sides swapped (a `seat` and a `view` follow)
 * - `signal`   `{ side, id }` a quick signal one seat sent, to both seats (at most one per seat every
 *              SIGNAL_GAP_MS; others are dropped quietly)
 */
export class MatchRoom extends Room {
  override maxClients = 2;
  override maxMessagesPerSecond = MAX_MESSAGES_PER_SECOND;
  #counted = false;
  /** Seconds per turn; a subclass may change it (tests use a short one). */
  turnSeconds = TURN_SECONDS;
  /** Seconds a found match has to start; a subclass may change it. */
  startSeconds = START_SECONDS;
  /** Made by the queue for two strangers, not by a link. */
  #found = false;
  /** Total seconds a player may be away during a match; a subclass may change it. */
  disconnectSeconds = DISCONNECT_SECONDS;
  /** Per side: disconnect time left (ms), when it went away, and the timer that ends its match. */
  #awayLeft: [number, number] = [0, 0];
  readonly #awaySince: [number | null, number | null] = [null, null];
  readonly #awayTimer: [{ clear(): void } | null, { clear(): void } | null] = [null, null];
  /** The turn clock stopped because its player is away: the time it had left. */
  #pausedMs: number | null = null;
  /** Where finished (and abandoned) matches are recorded; none by default. */
  record: RecordingSink | null = null;
  /** Player accounts; without them every seat is a guest's. */
  accounts: MatchAccounts | null = null;
  /** The account each seat was taken with: it holds until the match ends, whatever happens to the session. */
  readonly #owners: [SeatAccount | null, SeatAccount | null] = [null, null];
  /** Matches started in this room: a rematch is a match of its own. */
  #round = 1;
  #startedAt: string | null = null;
  #recorded = false;
  #host!: MatchHost;
  #turnKey: string | null = null;
  #turnTimer: { clear(): void } | null = null;
  #turnEndsAt = 0;
  readonly #seats = new Map<string, Side>();
  readonly #present: [boolean, boolean] = [false, false];
  /** When each seat last sent a quick signal. */
  readonly #signalAt: [number, number] = [0, 0];
  /** After the end: which sides asked to play again. */
  #rematch: [boolean, boolean] = [false, false];
  /** Call signs by side: the account's, or a guest's own, only if the shared list makes it; never free text. */
  readonly #names: [string | null, string | null] = [null, null];

  override onCreate(options: { map?: string; modifier?: string; found?: boolean } = {}): void {
    if (openRooms >= MAX_ROOMS) throw new Error('the server is full, try again in a few minutes');
    openRooms += 1;
    this.#counted = true;
    const maps = [...Object.keys(MAPS), ...MAP_POOL];
    const asked = options.map;
    const map = typeof asked === 'string' && (isCatalogMap(asked) || isGenerated(asked)) ? asked : (maps[randomInt(maps.length)] ?? 'alpha');
    const modifier: Modifier = options.modifier === 'night' ? 'night' : 'none';
    this.#host = new MatchHost(map, randomInt(2 ** 31), modifier);
    this.#awayLeft = [this.disconnectSeconds * 1000, this.disconnectSeconds * 1000];
    this.setMetadata({ map, modifier });
    this.#found = options.found === true;
    if (this.#found) this.clock.setTimeout(() => this.#noShow(), this.startSeconds * 1000);

    this.onMessage('setup', (client: Client, loadout: Loadout & { name?: unknown }) => {
      const side = this.#seats.get(client.sessionId);
      if (side === undefined) return;
      // Signed in, the name is the account's, whatever the client says.
      if (loadout && !this.#owners[side] && isCallsign(loadout.name) && this.#names[side] !== loadout.name) {
        this.#names[side] = loadout.name;
        this.broadcast('players', this.#players());
      }
      const r = this.#host.setup(side, loadout);
      if (!r.ok) client.send('refused', { error: r.error });
      this.#publish();
    });

    this.onMessage('signal', (client: Client, id: unknown) => {
      const side = this.#seats.get(client.sessionId);
      if (side === undefined || !isSignal(id) || !this.#host.started) return;
      const now = Date.now();
      if (now - this.#signalAt[side] < SIGNAL_GAP_MS) return;
      this.#signalAt[side] = now;
      this.broadcast('signal', { side, id });
    });

    this.onMessage('rematch', (client: Client, want: unknown) => {
      const side = this.#seats.get(client.sessionId);
      if (side === undefined || !this.#host.result) return;
      if (!this.#present[1 - side]) {
        client.send('refused', { error: 'opponent_left' });
        return;
      }
      this.#rematch[side] = want !== false;
      this.broadcast('rematch', { asked: this.#rematch });
      if (this.#rematch[0] && this.#rematch[1]) this.#restart();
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

  /** Reads the session cookie the browser sent. Everyone may play: this only says who it is. */
  override onAuth(_client: Client, _options: unknown, context: AuthContext): { account: SeatAccount | null } {
    const h = context.headers;
    return { account: this.accounts?.seatedBy({ origin: h.get('origin'), host: h.get('host'), cookie: h.get('cookie') }) ?? null };
  }

  override onJoin(client: Client): void {
    const side: Side = [...this.#seats.values()].includes(0) ? 1 : 0;
    this.#seats.set(client.sessionId, side);
    this.#present[side] = true;
    const { account } = client.auth as { account: SeatAccount | null };
    this.#owners[side] = account;
    this.#names[side] = account?.name ?? null;
    client.send('seat', { side, map: this.#host.map, modifier: this.#host.modifier, found: this.#found });
    this.broadcast('players', this.#players());
    this.#publish();
  }

  /** One of the two strangers is not there: the other goes back to searching. */
  #noShow(): void {
    if (this.#host.started) return;
    this.broadcast('noshow', {});
    void this.disconnect();
  }

  /** Who plays, in the words both may read: names, ratings, and whether the match is rated. No ID, nothing of the match. */
  #players(): { names: readonly (string | null)[]; ratings: readonly (Rating | null)[]; counts: Counts } {
    const [a, b] = this.#owners;
    return { names: this.#names, ratings: [a?.rating ?? null, b?.rating ?? null], counts: this.accounts?.counts(a, b) ?? 'no' };
  }

  override onDrop(client: Client): void {
    const side = this.#seats.get(client.sessionId);
    if (side === undefined) return;
    this.#present[side] = false;
    this.#cancelRematch();
    if (this.#running()) {
      this.#goAway(side);
      // Colyseus keeps the seat a little longer than the budget; the budget decides.
      this.allowReconnection(client, Math.ceil(this.#awayLeft[side] / 1000) + 5).catch(() => undefined);
    } else if (!this.#host.result) this.allowReconnection(client, RECONNECT_SECONDS).catch(() => undefined);
    this.#tellOther(side, false);
  }

  override onReconnect(client: Client): void {
    const side = this.#seats.get(client.sessionId);
    if (side === undefined) return;
    this.#present[side] = true;
    this.#comeBack(side);
    this.#tellOther(side, true);
    client.send('seat', { side, map: this.#host.map, modifier: this.#host.modifier, found: this.#found });
    client.send('players', this.#players());
    this.#sendTo(client, side);
    const turn = this.#host.turn;
    if (turn !== null) client.send('clock', this.#clockMessage(turn));
  }

  override onDispose(): void {
    if (this.#counted) openRooms -= 1;
    this.#counted = false;
    this.#turnTimer?.clear();
    for (const t of this.#awayTimer) t?.clear();
    this.#saveRecording();
  }

  /**
   * Both asked for a rematch: a new match in this room, same map and modifier, sides swapped. Each
   * player keeps its squad, deck and call sign.
   */
  #restart(): void {
    const old = this.#host;
    const loadouts = [old.loadout(0), old.loadout(1)] as const;
    this.#host = new MatchHost(old.map, randomInt(2 ** 31), old.modifier);
    for (const [id, side] of this.#seats) this.#seats.set(id, (1 - side) as Side);
    this.#round += 1;
    this.#owners.reverse();
    this.#names.reverse();
    this.#present.reverse();
    this.#turnTimer?.clear();
    this.#turnTimer = null;
    for (const [i, t] of this.#awayTimer.entries()) { t?.clear(); this.#awayTimer[i] = null; }
    this.#awaySince[0] = null;
    this.#awaySince[1] = null;
    this.#awayLeft = [this.disconnectSeconds * 1000, this.disconnectSeconds * 1000];
    this.#pausedMs = null;
    this.#turnKey = null;
    this.#startedAt = null;
    this.#recorded = false;
    this.#rematch = [false, false];
    const [l0, l1] = loadouts;
    if (l1) this.#host.setup(0, l1);
    if (l0) this.#host.setup(1, l0);
    this.broadcast('rematch', { asked: this.#rematch, started: true });
    for (const client of this.clients) {
      const side = this.#seats.get(client.sessionId);
      if (side !== undefined) client.send('seat', { side, map: this.#host.map, modifier: this.#host.modifier, found: this.#found });
    }
    this.broadcast('players', this.#players());
    this.#publish();
  }

  /** The match has started and not ended. */
  #running(): boolean {
    return this.#host.started && !this.#host.result;
  }

  /** A player dropped mid-match: its turn clock stops and its disconnect budget starts to run. */
  #goAway(side: Side): void {
    if (this.#awaySince[side] !== null) return;
    this.#awaySince[side] = Date.now();
    if (this.#host.turn === side && this.#turnTimer) {
      this.#pausedMs = Math.max(0, this.#turnEndsAt - Date.now());
      this.#turnTimer.clear();
      this.#turnTimer = null;
      this.broadcast('clock', this.#clockMessage(side));
    }
    this.#awayTimer[side] = this.clock.setTimeout(() => {
      this.#awayTimer[side] = null;
      this.#awayLeft[side] = 0;
      if (!this.#running()) return;
      this.#host.submit(side, { type: 'concede' });
      this.#publish();
    }, this.#awayLeft[side]);
  }

  /** A player came back: what it used comes off its budget, and its paused turn clock resumes. */
  #comeBack(side: Side): void {
    const since = this.#awaySince[side];
    if (since === null) return;
    this.#awaySince[side] = null;
    this.#awayLeft[side] = Math.max(0, this.#awayLeft[side] - (Date.now() - since));
    this.#awayTimer[side]?.clear();
    this.#awayTimer[side] = null;
    if (this.#host.turn === side && this.#pausedMs !== null && this.#host.turnKey !== null) {
      const ms = this.#pausedMs;
      this.#pausedMs = null;
      this.#startTurnClock(side, this.#host.turnKey, ms);
    }
  }

  /** A player went away after the end: nobody is waiting on a rematch any more. */
  #cancelRematch(): void {
    if (!this.#host.result || (!this.#rematch[0] && !this.#rematch[1])) return;
    this.#rematch = [false, false];
    this.broadcast('rematch', { asked: this.#rematch });
  }

  #clockMessage(side: Side): { side: Side; ms: number; paused?: boolean } {
    if (this.#pausedMs !== null && this.#host.turn === side) return { side, ms: this.#pausedMs, paused: true };
    return { side, ms: Math.max(0, this.#turnEndsAt - Date.now()) };
  }

  #startTurnClock(side: Side, key: string, ms: number): void {
    this.#turnTimer?.clear();
    this.#turnEndsAt = Date.now() + ms;
    this.#turnTimer = this.clock.setTimeout(() => {
      this.#turnTimer = null;
      if (this.#host.turnKey !== key) return;
      this.#host.timeOut(side);
      this.#publish();
    }, ms);
    this.broadcast('clock', { side, ms });
  }

  /** Records the match once: when it ends, or when the room closes on an unfinished one. */
  #saveRecording(): void {
    const recording = this.#host.recording();
    if (this.#recorded || !recording || !this.#startedAt) return;
    this.#recorded = true;
    const id = this.#round === 1 ? this.roomId : `${this.roomId}-${this.#round}`;
    const endedAt = new Date();
    this.record?.({ id, mode: 'online', build: BUILD, startedAt: this.#startedAt, endedAt: endedAt.toISOString(), recording });
    const r = recording.result;
    if (!r) return;
    const seat = (side: Side): PlayedSeat => ({
      kind: this.#owners[side] ? 'account' : 'guest',
      account: this.#owners[side]?.key ?? null,
      name: this.#names[side],
      squad: recording.config.squads[side],
    });
    const { map, modifier } = this.#host;
    const moves = this.accounts?.played({ id, mode: 'online', build: BUILD, endedAt: endedAt.getTime(), map, modifier, winner: r.winner, reason: r.reason, turn: r.turn, seats: [seat(0), seat(1)] });
    if (!moves) return;
    for (const side of [0, 1] as const) {
      const owner = this.#owners[side];
      if (owner) this.#owners[side] = { ...owner, rating: moves[side].rating };
    }
    this.broadcast('rated', { moves });
  }

  override onLeave(client: Client): void {
    const side = this.#seats.get(client.sessionId);
    if (side === undefined) return;
    this.#present[side] = false;
    this.#cancelRematch();
    // Nobody plays on in the place, or under the name, of a player who went before the start.
    if (!this.#host.started) {
      this.#seats.delete(client.sessionId);
      this.#host.vacate(side);
      this.#owners[side] = null;
      this.#names[side] = null;
      if (this.#found) this.#noShow();
    }
    // Leaving a running match on purpose, or not coming back in time, gives it up.
    if (this.#running()) {
      this.#host.submit(side, { type: 'concede' });
      this.#publish();
    }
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
    this.#pausedMs = null;
    const side = this.#host.turn;
    if (side === null || key === null) {
      for (const [i, t] of this.#awayTimer.entries()) { t?.clear(); this.#awayTimer[i] = null; }
      return;
    }
    const ms = this.turnSeconds * 1000;
    // The turn of a player who is away waits, its clock full, until it comes back.
    if (this.#awaySince[side] !== null) {
      this.#pausedMs = ms;
      this.broadcast('clock', this.#clockMessage(side));
      return;
    }
    this.#startTurnClock(side, key, ms);
  }

  #sendTo(client: Client, side: Side): void {
    const v = this.#host.view(side);
    if (v) client.send('view', v);
    else client.send('lobby', { seats: this.#seats.size, ready: [this.#host.ready(0), this.#host.ready(1)] });
  }

  #tellOther(side: Side, connected: boolean): void {
    const awayMs = !connected && this.#awaySince[side] !== null ? this.#awayLeft[side] : undefined;
    for (const c of this.clients) if (this.#seats.get(c.sessionId) === 1 - side) c.send('opponent', awayMs === undefined ? { connected } : { connected, awayMs });
  }
}
