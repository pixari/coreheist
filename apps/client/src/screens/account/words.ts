import type { Failure } from '../../platform/account.ts';

const WORDS: Readonly<Record<string, string>> = {
  password_short: 'Too short: use at least 12 characters. A few words in a row work well.',
  password_long: 'Too long: use at most 128 characters.',
  password_common: 'Too easy to guess. Try a few words that have nothing to do with each other.',
  signed_out: 'You were signed out. Sign in again.',
  wrong_passkey: 'That passkey was not accepted. Try again, or use your password.',
  passkey_cancelled: 'No passkey was used. Try again, or use your password.',
  passkey_exists: 'This device already has a passkey for your account.',
  passkey_failed: 'This device could not use a passkey. Use your password instead.',
  passkeys_full: 'You have ten passkeys already. Remove one first.',
  busy: 'The server is busy. Try again in a few seconds.',
  offline: 'No connection to the server. Try again in a moment.',
  unavailable: 'Accounts are not available right now. You can still play as a guest.',
};

function wait(seconds: number): string {
  if (seconds < 90) return `${seconds} seconds`;
  return `${Math.ceil(seconds / 60)} minutes`;
}

/** Why it did not work, for the player. `signingIn`: the ID may be what was wrong. */
export function failureText({ error, retryAfter }: Failure, signingIn = false): string {
  if (error === 'too_many') return `Too many tries. Wait ${wait(retryAfter ?? 60)}, then try again.`;
  if (error === 'wrong_credentials') return signingIn ? 'The ID or the password is not right.' : 'That is not your password.';
  return WORDS[error] ?? 'It did not work. Try again in a moment.';
}
