/** The tracker Umami's script leaves on the page; absent in development, or when a blocker removed it. */
interface Umami {
  track(event: string, data: Readonly<Record<string, string>>): unknown;
}

/** Counts an event in the site's cookieless analytics. Never disturbs the game. */
export function track(event: string, data: Readonly<Record<string, string>>): void {
  try {
    (window as unknown as { umami?: Umami }).umami?.track(event, data);
  } catch {
    // Not counted, and nobody needs to know.
  }
}
