declare const __BUILD__: string | undefined;

/** Commit and date of this build, or "dev" when not injected (tests). */
export const BUILD: string = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';
