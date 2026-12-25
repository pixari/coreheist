/** The player's account on this device: who is signed in, and what the account screen can ask for. */
import { signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { Account, AccountApi, Answer, Failure } from '../platform/account.ts';
import { downloadText } from '../platform/files.ts';
import type { AccountActions, FreshAccount } from '../screens/account/AccountScreen.tsx';
import { failureText } from '../screens/account/words.ts';

export interface AccountModel {
  /** Null when signed out; undefined until the server has answered. */
  readonly current: ReadonlySignal<Account | null | undefined>;
  /** An account created just now, until the player confirms having saved its ID. */
  readonly fresh: ReadonlySignal<FreshAccount | null>;
}

export function createAccount(api: AccountApi, guestName: () => string, toast: (text: string) => void): { model: AccountModel; actions: AccountActions; rename: () => Promise<void>; signedOut: () => void; refresh: () => Promise<void> } {
  const current = signal<Account | null | undefined>(undefined);
  const fresh = signal<FreshAccount | null>(null);

  /** Takes in an answer; null when it went well, or why not. */
  const settle = (a: Answer): Failure | null => {
    if (a.ok) {
      current.value = a.account;
      return null;
    }
    // Signed out from another device meanwhile.
    if (a.error === 'signed_out') current.value = null;
    return a;
  };
  void api.current().then((a) => { current.value = a.ok ? a.account : null; });

  const actions: AccountActions = {
    async create(password) {
      const a = await api.create(password, guestName());
      // Before `current`, so the account screen never flashes in between.
      if (a.ok && a.account) fresh.value = { id: a.account.id, password };
      return settle(a);
    },
    signIn: async (id, password) => settle(await api.signIn(id, password)),
    async signOut(everywhere) {
      const failure = settle(await api.signOut(everywhere));
      toast(failure ? failureText(failure) : everywhere ? 'Signed out on every device.' : 'Signed out.');
    },
    async changePassword(proof, newPassword) {
      const failure = settle(await api.changePassword(proof, newPassword));
      if (!failure) toast('Password changed. Your other devices are signed out.');
      return failure;
    },
    async remove(proof) {
      const failure = settle(await api.remove(proof));
      if (!failure) toast('Account deleted.');
      return failure;
    },
    passkeySignIn: async () => settle(await api.passkeySignIn()),
    async addPasskey(proof) {
      const failure = settle(await api.addPasskey(proof));
      if (!failure) toast('Passkey added.');
      return failure;
    },
    async removePasskey(id) {
      const failure = settle(await api.removePasskey(id));
      toast(failure ? failureText(failure) : 'Passkey removed.');
    },
    copyId(id) {
      const failed = (): void => toast('Copy did not work: select the ID and copy it.');
      if (!navigator.clipboard) return failed();
      void navigator.clipboard.writeText(id).then(() => toast('ID copied.'), failed);
    },
    downloadId(id) {
      downloadText('coreheist-id.txt', `Your CoreHeist account ID: ${id}\n\nYou sign in with this ID and your password, at ${location.origin}\nWithout both, the account cannot be recovered.\n`);
    },
    saved: () => { fresh.value = null; },
  };
  return {
    model: { current, fresh },
    actions,
    /** The server no longer knows this session. */
    signedOut: () => { current.value = null; },
    /** Asks again, after a match moved the rating. What is on screen stays if the server does not answer. */
    async refresh() {
      const a = await api.current();
      if (a.ok) current.value = a.account;
    },
    async rename() {
      const failure = settle(await api.rename());
      if (failure) toast(failureText(failure));
    },
  };
}
