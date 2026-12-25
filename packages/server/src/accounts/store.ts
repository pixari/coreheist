import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { ClassId, EndReason, Side } from '@coreheist/rules';
import Database from 'better-sqlite3';
import type { AccountCounts } from '../stats.ts';
import type { HistoryEntry, PlayedMatch, RatingMove } from './history.ts';
import { RATED_PER_PAIR, ratingChange, START_RATING } from './rating.ts';
import type { Rating, Score } from './rating.ts';

/** An account as the server keeps it. `key` and `loginId` never reach another player. */
export interface Account {
  readonly key: number;
  readonly loginId: string;
  readonly passwordHash: string;
  readonly name: string;
  readonly createdAt: number;
  readonly rating: number;
  /** Rated matches finished. */
  readonly rated: number;
}

export interface Session {
  readonly account: Account;
  readonly lastSeenAt: number;
}

/**
 * Applied in order, once each; `user_version` counts them. Only ever add to the end, and only add
 * tables or columns: during a deploy the old server may still have the file open.
 */
const MIGRATIONS: readonly (string | ((db: Database.Database) => void))[] = [
  `CREATE TABLE accounts (
     key INTEGER PRIMARY KEY AUTOINCREMENT,
     login_id TEXT NOT NULL UNIQUE,
     password_hash TEXT NOT NULL,
     name TEXT NOT NULL,
     created_at INTEGER NOT NULL
   ) STRICT;
   CREATE TABLE sessions (
     token_hash BLOB PRIMARY KEY,
     account INTEGER NOT NULL REFERENCES accounts (key) ON DELETE CASCADE,
     created_at INTEGER NOT NULL,
     last_seen_at INTEGER NOT NULL
   ) STRICT, WITHOUT ROWID;
   CREATE INDEX sessions_by_account ON sessions (account);
   CREATE INDEX sessions_by_last_seen ON sessions (last_seen_at);`,
  // Matches with at least one account in them. A seat of an account that was deleted keeps no trace of it.
  `CREATE TABLE matches (
     id TEXT PRIMARY KEY,
     mode TEXT NOT NULL,
     build TEXT NOT NULL,
     ended_at INTEGER NOT NULL,
     map TEXT NOT NULL,
     modifier TEXT NOT NULL,
     winner INTEGER,
     reason TEXT NOT NULL,
     turn INTEGER NOT NULL
   ) STRICT, WITHOUT ROWID;
   CREATE TABLE match_players (
     match TEXT NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
     side INTEGER NOT NULL,
     kind TEXT NOT NULL,
     account INTEGER REFERENCES accounts (key) ON DELETE SET NULL,
     guest_name TEXT,
     squad TEXT NOT NULL,
     ended_at INTEGER NOT NULL,
     PRIMARY KEY (match, side)
   ) STRICT, WITHOUT ROWID;
   CREATE INDEX match_players_by_account ON match_players (account, ended_at DESC, match DESC);`,
  `CREATE TABLE passkeys (
     credential_id TEXT PRIMARY KEY,
     account INTEGER NOT NULL REFERENCES accounts (key) ON DELETE CASCADE,
     public_key BLOB NOT NULL,
     counter INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   ) STRICT, WITHOUT ROWID;
   CREATE INDEX passkeys_by_account ON passkeys (account, created_at);`,
  (db) => {
    db.exec(`ALTER TABLE accounts ADD COLUMN rating INTEGER NOT NULL DEFAULT ${START_RATING};
      ALTER TABLE accounts ADD COLUMN rated INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE match_players ADD COLUMN rating INTEGER;
      ALTER TABLE match_players ADD COLUMN rating_change INTEGER;`);
    // The matches kept before there were ratings count too, in the order they were played.
    const kept = db.prepare('SELECT id FROM matches ORDER BY ended_at, id').all() as { id: string }[];
    for (const { id } of kept) rate(db, id);
  },
];

export interface Passkey {
  /** The credential's own ID, base64url. */
  readonly id: string;
  readonly publicKey: Uint8Array;
  /** Uses counted by the device; 0 for the many that do not count. */
  readonly counter: number;
  readonly createdAt: number;
}

export interface HistoryCursor {
  readonly endedAt: number;
  readonly id: string;
}

interface HistoryRow {
  readonly id: string;
  readonly mode: 'online' | 'bot';
  readonly endedAt: number;
  readonly map: string;
  readonly modifier: string;
  readonly winner: Side | null;
  readonly reason: EndReason;
  readonly turn: number;
  readonly side: Side;
  readonly squad: string;
  readonly kind: 'account' | 'guest' | 'bot';
  readonly guestName: string | null;
  readonly accountName: string | null;
  readonly rating: number | null;
  readonly ratingChange: number | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const BACKUPS_KEPT = 7;
const DAILY = /^accounts-\d{4}-\d{2}-\d{2}\.db$/;
const BEFORE_MIGRATION = /^before-v\d+\.db$/;

const ACCOUNT = 'a.key, a.login_id AS loginId, a.password_hash AS passwordHash, a.name, a.created_at AS createdAt, a.rating, a.rated';

/** Rated matches these two finished in the 24 hours up to `at`. */
function ratedTogether(db: Database.Database, a: number, b: number, at: number): number {
  return db.prepare(
    `SELECT count(*) FROM match_players x JOIN match_players y ON y.match = x.match AND y.side <> x.side
      WHERE x.account = ? AND y.account = ? AND x.rating_change IS NOT NULL AND x.ended_at > ? AND x.ended_at <= ?`,
  ).pluck().get(a, b, at - DAY_MS, at) as number;
}

/** Moves the ratings of a match already kept; null when it does not count. Runs inside the caller's transaction. */
function rate(db: Database.Database, id: string): [RatingMove, RatingMove] | null {
  const m = db.prepare('SELECT mode, winner, ended_at AS endedAt FROM matches WHERE id = ?').get(id) as { mode: string; winner: Side | null; endedAt: number };
  const seats = db
    .prepare('SELECT a.key, a.rating AS value, a.rated AS matches FROM match_players p JOIN accounts a ON a.key = p.account WHERE p.match = ? ORDER BY p.side')
    .all(id) as (Rating & { key: number })[];
  const [a, b] = seats;
  if (m.mode !== 'online' || !a || !b || a.key === b.key || ratedTogether(db, a.key, b.key, m.endedAt) >= RATED_PER_PAIR) return null;
  const move = (own: Rating & { key: number }, theirs: Rating, side: Side): RatingMove => {
    const score: Score = m.winner === null ? 0.5 : m.winner === side ? 1 : 0;
    const change = ratingChange(own, theirs, score);
    const rating = { value: own.value + change, matches: own.matches + 1 };
    db.prepare('UPDATE accounts SET rating = ?, rated = ? WHERE key = ?').run(rating.value, rating.matches, own.key);
    db.prepare('UPDATE match_players SET rating = ?, rating_change = ? WHERE match = ? AND side = ?').run(rating.value, change, id, side);
    return { change, rating };
  };
  return [move(a, b, 0), move(b, a, 1)];
}

/** All the SQL of the accounts, over one SQLite file: `<dir>/accounts.db`, copies in `<dir>/backups`. */
export class AccountStore {
  readonly #db: Database.Database;
  readonly #backups: string;

  constructor(dir: string) {
    this.#backups = join(dir, 'backups');
    mkdirSync(this.#backups, { recursive: true });
    this.#db = new Database(join(dir, 'accounts.db'), { timeout: 5000 });
    this.#db.pragma('journal_mode = WAL');
    this.#db.pragma('foreign_keys = ON');
    // What is deleted is overwritten, not only unlinked.
    this.#db.pragma('secure_delete = ON');
    this.#migrate();
  }

  #version(): number {
    return this.#db.pragma('user_version', { simple: true }) as number;
  }

  #migrate(): void {
    const from = this.#version();
    if (from > 0 && from < MIGRATIONS.length) {
      const copy = join(this.#backups, `before-v${MIGRATIONS.length}.db`);
      if (!existsSync(copy)) this.#db.prepare('VACUUM INTO ?').run(copy);
    }
    // Immediate: of two servers starting together, the second waits and finds the work done.
    this.#db.transaction(() => {
      for (let v = this.#version(); v < MIGRATIONS.length; v++) {
        const step = MIGRATIONS[v];
        if (typeof step === 'function') step(this.#db);
        else this.#db.exec(step ?? '');
        this.#db.pragma(`user_version = ${v + 1}`);
      }
    }).immediate();
  }

  /** The new account, or null if the ID is taken. */
  create(a: Omit<Account, 'key' | 'rating' | 'rated'>): Account | null {
    const r = this.#db
      .prepare('INSERT INTO accounts (login_id, password_hash, name, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (login_id) DO NOTHING')
      .run(a.loginId, a.passwordHash, a.name, a.createdAt);
    return r.changes === 1 ? { ...a, key: Number(r.lastInsertRowid), rating: START_RATING, rated: 0 } : null;
  }

  byLoginId(loginId: string): Account | null {
    return (this.#db.prepare(`SELECT ${ACCOUNT} FROM accounts a WHERE a.login_id = ?`).get(loginId) as Account | undefined) ?? null;
  }

  rename(key: number, name: string): void {
    this.#db.prepare('UPDATE accounts SET name = ? WHERE key = ?').run(name, key);
  }

  /** The same password under a newer hash; nothing happens if the password changed meanwhile. */
  rehash(key: number, from: string, to: string): void {
    this.#db.prepare('UPDATE accounts SET password_hash = ? WHERE key = ? AND password_hash = ?').run(to, key, from);
  }

  /**
   * A new password, ending every session but `keep`. False if the password is no longer the one that was
   * checked (another device changed it first).
   */
  changePassword(key: number, from: string, to: string, keep: Buffer): boolean {
    return this.#db.transaction(() => {
      const r = this.#db.prepare('UPDATE accounts SET password_hash = ? WHERE key = ? AND password_hash = ?').run(to, key, from);
      if (r.changes !== 1) return false;
      this.#db.prepare('DELETE FROM sessions WHERE account = ? AND token_hash <> ?').run(key, keep);
      return true;
    })();
  }

  /** Removes the account, its sessions and passkeys, its link to past matches, and the matches nobody else keeps. */
  delete(key: number): void {
    this.#db.transaction(() => {
      this.#db.prepare(
        `DELETE FROM matches WHERE id IN (SELECT match FROM match_players WHERE account = :key)
           AND NOT EXISTS (SELECT 1 FROM match_players p WHERE p.match = matches.id AND p.account <> :key)`,
      ).run({ key });
      this.#db.prepare('DELETE FROM accounts WHERE key = ?').run(key);
    })();
  }

  /**
   * Keeps a finished match, once, if an account played it, and moves the ratings if it counts. An account
   * deleted meanwhile counts as deleted.
   */
  addMatch(m: PlayedMatch): [RatingMove, RatingMove] | null {
    return this.#db.transaction(() => {
      const exists = this.#db.prepare('SELECT 1 FROM accounts WHERE key = ?');
      const accounts = m.seats.map((s) => (s.kind === 'account' && exists.get(s.account) ? s.account : null));
      if (accounts.every((a) => a === null)) return null;
      const added = this.#db
        .prepare('INSERT INTO matches (id, mode, build, ended_at, map, modifier, winner, reason, turn) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING')
        .run(m.id, m.mode, m.build, m.endedAt, m.map, m.modifier, m.winner, m.reason, m.turn);
      if (added.changes !== 1) return null;
      const seat = this.#db.prepare('INSERT INTO match_players (match, side, kind, account, guest_name, squad, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
      for (const [side, s] of m.seats.entries()) {
        seat.run(m.id, side, s.kind, accounts[side], s.kind === 'guest' ? s.name : null, JSON.stringify(s.squad), m.endedAt);
      }
      return rate(this.#db, m.id);
    })();
  }

  /** Whether one more match between these two, finished at `now`, would be rated. */
  pairOpen(a: number, b: number, now: number): boolean {
    return ratedTogether(this.#db, a, b, now) < RATED_PER_PAIR;
  }

  /** The account's matches from the newest, after the one named by `before`. */
  history(key: number, before: HistoryCursor | null, limit: number): HistoryEntry[] {
    const rows = this.#db.prepare(
      `SELECT m.id, m.mode, m.ended_at AS endedAt, m.map, m.modifier, m.winner, m.reason, m.turn, me.side, me.squad, me.rating, me.rating_change AS ratingChange,
              them.kind, them.guest_name AS guestName, a.name AS accountName
         FROM match_players me
         JOIN matches m ON m.id = me.match
         JOIN match_players them ON them.match = me.match AND them.side <> me.side
         LEFT JOIN accounts a ON a.key = them.account
        WHERE me.account = :key AND (me.ended_at, me.match) < (:at, :id)
        ORDER BY me.ended_at DESC, me.match DESC
        LIMIT :limit`,
    ).all({ key, at: before?.endedAt ?? Number.MAX_SAFE_INTEGER, id: before?.id ?? '', limit }) as HistoryRow[];
    return rows.map((r) => ({
      id: r.id,
      mode: r.mode,
      endedAt: r.endedAt,
      map: r.map,
      night: r.modifier === 'night',
      outcome: r.winner === null ? 'draw' : r.winner === r.side ? 'win' : 'loss',
      reason: r.reason,
      turn: r.turn,
      squad: JSON.parse(r.squad) as ClassId[],
      rated: r.rating === null || r.ratingChange === null ? null : { change: r.ratingChange, rating: r.rating },
      opponent: r.kind === 'account'
        ? { kind: r.accountName === null ? 'deleted' : 'player', name: r.accountName }
        : { kind: r.kind, name: r.guestName },
    }));
  }

  /** How many accounts there are and how many of them play. */
  counts(): AccountCounts {
    const created = this.#db.prepare("SELECT date(created_at / 1000, 'unixepoch') AS day, count(*) AS n FROM accounts GROUP BY day").all() as { day: string; n: number }[];
    const played = this.#db
      .prepare('SELECT count(*) AS once, count(*) FILTER (WHERE n >= 2) AS twice FROM (SELECT count(*) AS n FROM match_players WHERE account IS NOT NULL GROUP BY account)')
      .get() as { once: number; twice: number };
    return {
      total: created.reduce((sum, d) => sum + d.n, 0),
      playedOnce: played.once,
      playedTwice: played.twice,
      created: new Map(created.map((d) => [d.day, d.n])),
    };
  }

  /** The account's passkeys, oldest first. */
  passkeys(account: number): Pick<Passkey, 'id' | 'createdAt'>[] {
    return this.#db
      .prepare('SELECT credential_id AS id, created_at AS createdAt FROM passkeys WHERE account = ? ORDER BY created_at, credential_id')
      .all(account) as Pick<Passkey, 'id' | 'createdAt'>[];
  }

  /** False when it is already there or the account has `max` of them. */
  addPasskey(p: Passkey & { readonly account: number }, max: number): boolean {
    return this.#db
      .prepare(
        `INSERT INTO passkeys (credential_id, account, public_key, counter, created_at)
           SELECT ?, key, ?, ?, ? FROM accounts WHERE key = ? AND (SELECT count(*) FROM passkeys WHERE account = key) < ?
           ON CONFLICT (credential_id) DO NOTHING`,
      )
      .run(p.id, Buffer.from(p.publicKey), p.counter, p.createdAt, p.account, max).changes === 1;
  }

  passkey(id: string): (Passkey & { readonly account: Account }) | null {
    const row = this.#db
      .prepare(`SELECT ${ACCOUNT}, p.credential_id AS id, p.public_key AS publicKey, p.counter, p.created_at AS addedAt FROM passkeys p JOIN accounts a ON a.key = p.account WHERE p.credential_id = ?`)
      .get(id) as (Account & Omit<Passkey, 'createdAt'> & { addedAt: number }) | undefined;
    if (!row) return null;
    const { id: credential, publicKey, counter, addedAt, ...account } = row;
    return { id: credential, publicKey, counter, createdAt: addedAt, account };
  }

  usedPasskey(id: string, counter: number): void {
    this.#db.prepare('UPDATE passkeys SET counter = ? WHERE credential_id = ?').run(counter, id);
  }

  removePasskey(account: number, id: string): void {
    this.#db.prepare('DELETE FROM passkeys WHERE account = ? AND credential_id = ?').run(account, id);
  }

  /** Opens a session, only while the password is still the one that was checked. */
  openSession(tokenHash: Buffer, account: Account, now: number): boolean {
    return this.#db
      .prepare('INSERT INTO sessions (token_hash, account, created_at, last_seen_at) SELECT ?, key, ?, ? FROM accounts WHERE key = ? AND password_hash = ?')
      .run(tokenHash, now, now, account.key, account.passwordHash).changes === 1;
  }

  /** The session, if it was last used at or after `since`. */
  session(tokenHash: Buffer, since: number): Session | null {
    const row = this.#db
      .prepare(`SELECT ${ACCOUNT}, s.last_seen_at AS lastSeenAt FROM sessions s JOIN accounts a ON a.key = s.account WHERE s.token_hash = ? AND s.last_seen_at >= ?`)
      .get(tokenHash, since) as (Account & { lastSeenAt: number }) | undefined;
    if (!row) return null;
    const { lastSeenAt, ...account } = row;
    return { account, lastSeenAt };
  }

  touchSession(tokenHash: Buffer, now: number): void {
    this.#db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?').run(now, tokenHash);
  }

  closeSession(tokenHash: Buffer): void {
    this.#db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }

  closeSessions(key: number): void {
    this.#db.prepare('DELETE FROM sessions WHERE account = ?').run(key);
  }

  purgeSessions(before: number): void {
    this.#db.prepare('DELETE FROM sessions WHERE last_seen_at < ?').run(before);
  }

  /**
   * Writes the day's copy unless it is there already, and drops the old ones: seven daily copies, and
   * copies made before a migration once they are seven days old. A deleted account is gone from all
   * of them within a week.
   */
  async backup(now: number): Promise<void> {
    const file = join(this.#backups, `accounts-${new Date(now).toISOString().slice(0, 10)}.db`);
    if (!existsSync(file)) {
      // Renamed only when complete: a crash halfway never leaves a broken copy under a good name.
      await this.#db.backup(`${file}.part`);
      renameSync(`${file}.part`, file);
    }
    const files = readdirSync(this.#backups);
    const old = files.filter((f) => DAILY.test(f)).sort().slice(0, -BACKUPS_KEPT);
    const stale = files.filter((f) => BEFORE_MIGRATION.test(f) && statSync(join(this.#backups, f)).mtimeMs < now - BACKUPS_KEPT * DAY_MS);
    for (const f of [...old, ...stale]) rmSync(join(this.#backups, f), { force: true });
  }

  close(): void {
    this.#db.close();
  }
}
