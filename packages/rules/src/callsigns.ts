/**
 * Call signs: the names players go by in an online match. They are made from two fixed word lists and a
 * number, never typed, so a stranger's name can't carry anything a player did not choose from here.
 */
const FIRST = [
  'Silent', 'Rapid', 'Iron', 'Neon', 'Shadow', 'Crimson', 'Arctic', 'Static', 'Hollow', 'Lucky', 'Sly', 'Feral',
  'Quiet', 'Bold', 'Swift', 'Frost', 'Ember', 'Cobalt', 'Rogue', 'Lone', 'Midnight', 'Steel', 'Velvet', 'Wild',
] as const;
const SECOND = [
  'Fox', 'Viper', 'Raven', 'Wolf', 'Lynx', 'Hawk', 'Moth', 'Otter', 'Badger', 'Cobra', 'Heron', 'Jackal',
  'Mantis', 'Falcon', 'Comet', 'Echo', 'Cipher', 'Spark', 'Drift', 'Rook', 'Gecko', 'Marten', 'Orca', 'Wasp',
] as const;

/** How many different call signs there are. */
export const CALLSIGN_COUNT = FIRST.length * SECOND.length * 90;

/** The call sign numbered `n` (any integer; it wraps). Numbers run 10 to 99. */
export function callsign(n: number): string {
  const i = ((Math.trunc(n) % CALLSIGN_COUNT) + CALLSIGN_COUNT) % CALLSIGN_COUNT;
  const num = 10 + (i % 90);
  const rest = Math.floor(i / 90);
  return `${FIRST[rest % FIRST.length]} ${SECOND[Math.floor(rest / FIRST.length)]} ${num}`;
}

/** Whether `s` is a call sign this list makes, exactly. */
export function isCallsign(s: unknown): s is string {
  if (typeof s !== 'string' || s.length > 32) return false;
  const m = /^([A-Z][a-z]+) ([A-Z][a-z]+) ([1-9]\d)$/.exec(s);
  return !!m && (FIRST as readonly string[]).includes(m[1] as string) && (SECOND as readonly string[]).includes(m[2] as string);
}
