import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createGunzip } from 'node:zlib';
import { recordingDays } from './recordings.ts';
import type { StoredMatch } from './recordings.ts';

/** Matches begun, and how many of those reached a result (giving up is a result). */
export interface Played {
  readonly started: number;
  readonly finished: number;
}

export interface MatchCounts {
  readonly bot: Played;
  readonly online: Played;
}

export interface AccountCounts {
  /** Accounts that exist now; a deleted one leaves every count. */
  readonly total: number;
  /** Accounts that finished at least one match while signed in. */
  readonly playedOnce: number;
  /** Accounts that finished at least two. */
  readonly playedTwice: number;
  /** Accounts by the UTC day they were created. */
  readonly created: ReadonlyMap<string, number>;
}

/** Counts one day's file line by line. A damaged end (a crash while writing) loses only what follows it. */
async function countDay(file: string): Promise<MatchCounts> {
  const counts = { bot: { started: 0, finished: 0 }, online: { started: 0, finished: 0 } };
  const count = (line: string): void => {
    if (!line) return;
    const m = JSON.parse(line) as StoredMatch;
    const of = counts[m.mode];
    of.started++;
    if (m.recording.result) of.finished++;
  };
  try {
    const source = createReadStream(file);
    const text = createGunzip();
    source.on('error', (e) => text.destroy(e));
    let rest = '';
    for await (const chunk of source.pipe(text).setEncoding('utf8')) {
      const lines = (rest + String(chunk)).split('\n');
      rest = lines.pop() ?? '';
      lines.forEach(count);
    }
  } catch (e) {
    console.error(`stats: ${file} is not whole:`, e);
  }
  return counts;
}

/** Counts the recorded matches by day (UTC, the day they ended). A day is read again only when its file has grown. */
export class MatchCounter {
  readonly #dir: string;
  readonly #days = new Map<string, { readonly size: number; readonly counts: MatchCounts }>();

  constructor(dir: string) {
    this.#dir = dir;
  }

  async days(): Promise<ReadonlyMap<string, MatchCounts>> {
    const out = new Map<string, MatchCounts>();
    for (const day of await recordingDays(this.#dir)) {
      const file = join(this.#dir, `${day}.ndjson.gz`);
      const { size } = await stat(file);
      const known = this.#days.get(day);
      const counts = known?.size === size ? known.counts : await countDay(file);
      this.#days.set(day, { size, counts });
      out.set(day, counts);
    }
    return out;
  }
}
