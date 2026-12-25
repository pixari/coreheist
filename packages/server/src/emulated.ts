import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import type { Intent, MatchView, Result, Side } from '@coreheist/rules';
import { Random, randomDeck, randomSquad, strongBot } from '@coreheist/sim';

/** After this many refused intents in one turn the player ends its turn, like the local session. */
const REFUSALS_PER_TURN = 20;

/** Gap between two intents of an emulated player: well under the server's message limit. */
const SEND_GAP_MS = 40;

export interface EmulatedOptions {
  readonly endpoint: string;
  readonly seed: number;
  /** Join this room; without it, create a new one. */
  readonly roomId?: string;
  /** Find the opponent through the queue instead. */
  readonly search?: boolean;
  readonly map?: string;
  /** Drop the connection once, at this own turn, then reconnect. */
  readonly dropAtTurn?: number;
  /** Sent with every request, like a browser's cookie: this is how a player is signed in. */
  readonly headers?: Readonly<Record<string, string>>;
  /** With `dropAtTurn`: never come back. */
  readonly stayAway?: boolean;
}

export interface EmulatedReport {
  side: Side | null;
  result: Result | null;
  views: number;
  intents: number;
  refused: number;
  reconnected: boolean;
  /** Call signs by side, as last told by the server. */
  names: readonly (string | null)[];
  /** Anything that broke the rules of the protocol, e.g. a view for the wrong seat. */
  problems: string[];
}

/**
 * A strong bot playing through the real server, as a person would: it sees only the views the
 * server sends to its seat and answers with intents.
 */
export class EmulatedPlayer {
  readonly report: EmulatedReport = { side: null, result: null, views: 0, intents: 0, refused: 0, reconnected: false, names: [], problems: [] };
  readonly #opts: EmulatedOptions;
  readonly #client: Client;
  readonly #bot;
  readonly #rng: Random;
  #room: Room | null = null;
  #last: MatchView | null = null;
  #lastIntent: Intent | null = null;
  #refusedThisTurn = 0;
  #turnSeen = -1;
  #dropped = false;
  #lastSentAt = 0;
  #done!: (r: EmulatedReport) => void;
  readonly finished: Promise<EmulatedReport>;

  constructor(opts: EmulatedOptions) {
    this.#opts = opts;
    this.#client = new Client(opts.endpoint, opts.headers ? { headers: { ...opts.headers } } : {});
    this.#bot = strongBot(opts.seed);
    this.#rng = new Random(opts.seed ^ 0x9e3779b9);
    this.finished = new Promise((resolve) => { this.#done = resolve; });
  }

  get roomId(): string | undefined {
    return this.#room?.roomId;
  }

  async connect(): Promise<this> {
    const roomId = this.#opts.search ? await this.#search() : this.#opts.roomId;
    const room = roomId
      ? await this.#client.joinById(roomId)
      : await this.#client.create('match', this.#opts.map ? { map: this.#opts.map } : {});
    this.#attach(room);
    room.send('setup', { squad: randomSquad(this.#rng), deck: randomDeck(this.#rng) });
    return this;
  }

  /** Waits in the queue until an opponent is found. */
  async #search(): Promise<string> {
    const queue = await this.#client.joinOrCreate('queue');
    queue.onMessage('searching', () => {});
    const { match } = await new Promise<{ match: string }>((found) => queue.onMessage('found', found));
    await queue.leave(true);
    return match;
  }

  async leave(): Promise<void> {
    await this.#room?.leave(true);
  }

  #attach(room: Room): void {
    this.#room = room;
    room.onMessage('seat', (m: { side: Side }) => {
      if (this.report.side !== null && this.report.side !== m.side) this.report.problems.push('seat changed');
      this.report.side = m.side;
    });
    room.onMessage('players', (m: { names: (string | null)[] }) => { this.report.names = m.names; });
    room.onMessage('lobby', () => {});
    room.onMessage('opponent', () => {});
    room.onMessage('clock', () => {});
    room.onMessage('view', (v: MatchView) => this.#onView(v));
    room.onMessage('refused', (m: { error: string }) => this.#onRefused(m.error));
  }

  #onView(v: MatchView): void {
    this.report.views++;
    if (this.report.side !== null && v.side !== this.report.side) this.report.problems.push(`got a view for side ${v.side}`);
    this.#last = v;
    if (v.result) {
      this.report.result = v.result;
      this.#done(this.report);
      return;
    }
    if (!v.turn.own) return;
    const turn = v.turn.number[v.side];
    if (turn !== this.#turnSeen) {
      this.#turnSeen = turn;
      this.#refusedThisTurn = 0;
      if (this.#opts.dropAtTurn === turn && !this.#dropped) {
        this.#dropped = true;
        void this.#dropAndReconnect();
        return;
      }
    }
    this.#act(v);
  }

  #onRefused(error: string): void {
    this.report.refused++;
    if (this.#lastIntent) this.#bot.rejected(error, this.#lastIntent);
    if (++this.#refusedThisTurn >= REFUSALS_PER_TURN) this.#send({ type: 'endTurn' });
    else if (this.#last?.turn.own && !this.#last.result) this.#act(this.#last);
  }

  #act(v: MatchView): void {
    this.#send(this.#refusedThisTurn >= REFUSALS_PER_TURN ? { type: 'endTurn' } : this.#bot.next(v));
  }

  /**
   * Sends at most one intent every SEND_GAP_MS: the server drops a client that floods it, and a
   * person never sends faster than this either.
   */
  #send(intent: Intent): void {
    this.#lastIntent = intent;
    this.report.intents++;
    const wait = this.#lastSentAt + SEND_GAP_MS - Date.now();
    const go = (): void => {
      this.#lastSentAt = Date.now();
      this.#room?.send('intent', intent);
    };
    if (wait > 0) setTimeout(go, wait);
    else go();
  }

  async #dropAndReconnect(): Promise<void> {
    const room = this.#room;
    if (!room) return;
    const token = room.reconnectionToken;
    room.reconnection.enabled = false;
    await room.leave(false);
    if (this.#opts.stayAway) {
      this.#room = null;
      this.#done(this.report);
      return;
    }
    await new Promise((r) => setTimeout(r, 200));
    const back = await this.#client.reconnect(token);
    this.report.reconnected = true;
    this.#attach(back);
  }
}

/** Plays one match between two emulated players; resolves with both reports. */
export async function emulateMatch(endpoint: string, seed: number, opts: { map?: string; dropAtTurn?: number; stayAway?: boolean; headers?: readonly [Record<string, string>, Record<string, string>] } = {}): Promise<[EmulatedReport, EmulatedReport]> {
  const a = await new EmulatedPlayer({ endpoint, seed, ...(opts.map ? { map: opts.map } : {}), ...(opts.headers ? { headers: opts.headers[0] } : {}) }).connect();
  const roomId = a.roomId ?? '';
  const drop = opts.dropAtTurn ? { dropAtTurn: opts.dropAtTurn, stayAway: opts.stayAway === true } : {};
  const b = await new EmulatedPlayer({ endpoint, seed: seed + 1, roomId, ...drop, ...(opts.headers ? { headers: opts.headers[1] } : {}) }).connect();
  const reports = await Promise.all([a.finished, b.finished]);
  await Promise.all([a.leave(), b.leave()]);
  return reports;
}
