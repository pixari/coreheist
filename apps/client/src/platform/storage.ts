/** Small values kept in the browser between visits. Any failure (private mode, quota) is silent. */

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The parsed JSON at `key`, or undefined when missing or unreadable. */
export function readJson(key: string, from: Pick<Storage, 'getItem'> | null = storage()): unknown {
  try {
    const raw = from?.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : undefined;
  } catch {
    return undefined;
  }
}

export function writeJson(key: string, value: unknown, to: Pick<Storage, 'setItem'> | null = storage()): void {
  try {
    to?.setItem(key, JSON.stringify(value));
  } catch {
    // Nothing to do: the value is simply not remembered.
  }
}
