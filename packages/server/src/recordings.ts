import { appendFile, mkdir, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Recording } from '@coreheist/rules';

/** A recorded match with what the rules do not know: where it was played, when, with which build. */
export interface StoredMatch {
  readonly id: string;
  /** "online": two people through the match server; "bot": a person against the bot in the browser. */
  readonly mode: 'online' | 'bot';
  /** The commit the match was played with: a recording replays with those rules. */
  readonly build: string;
  readonly startedAt: string;
  readonly endedAt: string;
  readonly recording: Recording;
  /** For matches the server did not host: whether replaying the moves gave the recorded result. */
  readonly verified?: boolean;
}

export type RecordingSink = (match: StoredMatch) => void;

const DAY_FILE = /^\d{4}-\d{2}-\d{2}\.ndjson\.gz$/;

/**
 * Appends each match to `<dir>/<day>.ndjson.gz`, one gzip member per match: the file stays a valid
 * gzip stream (`zcat` reads it whole) and a crash loses at most the match being written.
 */
export function fileSink(dir: string): RecordingSink {
  let queue = Promise.resolve();
  return (match) => {
    const line = gzipSync(JSON.stringify(match) + '\n');
    const file = join(dir, `${match.endedAt.slice(0, 10)}.ndjson.gz`);
    queue = queue
      .then(async () => {
        await mkdir(dir, { recursive: true });
        await appendFile(file, line);
      })
      .catch((e: unknown) => console.error('could not save a match recording', e));
  };
}

/** Days with recordings, oldest first. */
export async function recordingDays(dir: string): Promise<string[]> {
  const files = await readdir(dir).catch(() => [] as string[]);
  return files.filter((f) => DAY_FILE.test(f)).map((f) => f.slice(0, 10)).sort();
}

/** One day's recordings, gzipped NDJSON; null if there are none or the day is malformed. */
export async function recordingsOf(dir: string, day: string): Promise<Buffer | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return readFile(join(dir, `${day}.ndjson.gz`)).catch(() => null);
}
