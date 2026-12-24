import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Button, Field, Icon, IconButton, Panel, Segmented } from '../../ui/index.ts';
import type { Account, Failure } from '../../platform/account.ts';
import { Frame, Label } from '../frame/Frame.tsx';
import type { MainTab } from '../frame/Frame.tsx';
import { failureText } from './words.ts';
import s from './AccountScreen.module.css';

/** An account just created: the password is kept only to let the browser save both together. */
export interface FreshAccount {
  readonly id: string;
  readonly password: string;
}

/** What the screen can ask for. The ones with an answer give null when it worked, or why it did not. */
export interface AccountActions {
  create(password: string): Promise<Failure | null>;
  signIn(id: string, password: string): Promise<Failure | null>;
  signOut(everywhere: boolean): Promise<void>;
  changePassword(password: string, newPassword: string): Promise<Failure | null>;
  remove(password: string): Promise<Failure | null>;
  copyId(id: string): void;
  downloadId(id: string): void;
  /** The player has saved the ID of the new account. */
  saved(): void;
}

export type SignedOutView = 'new' | 'signIn';
export type SignedInView = 'main' | 'password' | 'delete';

export interface AccountScreenProps {
  /** Null when signed out; undefined until known. */
  readonly account: Account | null | undefined;
  readonly fresh: FreshAccount | null;
  /** The call sign the player goes by now. */
  readonly callsign: string;
  readonly actions: AccountActions;
  readonly onNewCallsign: () => void;
  readonly onHistory: () => void;
  readonly onBack: () => void;
  readonly onTab: (tab: MainTab) => void;
  /** Where the screen starts, for the gallery. */
  readonly signedOut?: SignedOutView;
  readonly signedIn?: SignedInView;
  readonly failure?: Failure;
}

const NEW_PASSWORD_HINT = 'At least 12 characters. A few words in a row are easy to remember and hard to guess.';

/** The player's account: creating it, saving its ID, signing in, and looking after it. */
export function AccountScreen(p: AccountScreenProps) {
  if (p.fresh) return <SaveId fresh={p.fresh} actions={p.actions} />;
  if (p.account === undefined) return <Frame id="account" title="Account" tab="account" onTab={p.onTab} onBack={p.onBack}><p class={s.text} role="status">Checking…</p></Frame>;
  return p.account ? <SignedIn {...p} account={p.account} /> : <SignedOut {...p} />;
}

/** A form's state: what went wrong last, and whether it is waiting for the server. */
function useSend(initial: Failure | undefined) {
  const [failure, setFailure] = useState<Failure | null>(initial ?? null);
  const [busy, setBusy] = useState(false);
  return {
    failure,
    busy,
    clear: () => setFailure(null),
    async send(ask: () => Promise<Failure | null>): Promise<boolean> {
      setBusy(true);
      setFailure(null);
      const f = await ask();
      setFailure(f);
      setBusy(false);
      return !f;
    },
  };
}

/** A real form, so Enter works and the browser offers to fill in or save the password. */
function Form({ id, onSubmit, children }: { readonly id: string; readonly onSubmit: () => void; readonly children: ComponentChildren }) {
  return (
    <form id={id} class={s.form} noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      {children}
    </form>
  );
}

function Problem({ failure, signingIn = false }: { readonly failure: Failure | null; readonly signingIn?: boolean }) {
  return failure && <p class={s.failed} role="alert">{failureText(failure, signingIn)}</p>;
}

function SignedOut({ callsign, actions, onBack, onTab, signedOut = 'new', failure }: AccountScreenProps) {
  const [view, setView] = useState(signedOut);
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const form = useSend(failure);
  const isNew = view === 'new';
  return (
    <Frame
      id="account"
      title="Account"
      tab="account"
      onTab={onTab}
      onBack={onBack}
      footer={
        <Button id="account-go" variant="primary" icon={isNew ? 'profile' : 'key'} block submits="account-form" disabled={form.busy}>
          {form.busy ? 'One moment…' : isNew ? 'Create account' : 'Sign in'}
        </Button>
      }
    >
      <Segmented
        label="New account or sign in"
        value={view}
        onChange={(v) => { setView(v); setPassword(''); form.clear(); }}
        options={[{ value: 'new', label: 'New account' }, { value: 'signIn', label: 'Sign in' }]}
      />
      {isNew ? (
        <>
          <p class={s.text}>Pick a password: that is all we ask. No email, no name. We give you an ID to sign in with, and you stay <b>{callsign}</b> on every device.</p>
          <Form key="new" id="account-form" onSubmit={() => void form.send(() => actions.create(password))}>
            <Field id="new-password" kind="password" label="Password" autoComplete="new-password" hint={NEW_PASSWORD_HINT} value={password} onInput={setPassword} />
            <Problem failure={form.failure} />
          </Form>
          <p class={s.small}>You don't need an account to play.</p>
        </>
      ) : (
        <>
          <Form key="in" id="account-form" onSubmit={() => void form.send(() => actions.signIn(id, password))}>
            <Field id="login-id" kind="code" label="Your ID" autoComplete="username" placeholder="XXXX-XXXX-XXXX" value={id} onInput={setId} />
            <Field id="login-password" kind="password" label="Password" autoComplete="current-password" value={password} onInput={setPassword} />
            <Problem failure={form.failure} signingIn />
          </Form>
          <p class={s.small}>Lost your ID? Look in the browser where you saved the password, in the file you downloaded, or on a device where you are still signed in.</p>
        </>
      )}
    </Frame>
  );
}

/**
 * The one moment the player must keep the ID. It is a form with both the ID and the password, because
 * browsers offer to save a login when such a form is sent; the ID did not exist when the password was typed.
 */
function SaveId({ fresh, actions }: { readonly fresh: FreshAccount; readonly actions: AccountActions }) {
  return (
    <Frame id="account" title="Save your ID" footer={<Button id="id-saved" variant="primary" icon="confirm" block submits="save-id">I saved it</Button>}>
      <p class={s.text}>Your account is ready. This is your ID: you need it, with your password, to sign in on another device.</p>
      <Form id="save-id" onSubmit={actions.saved}>
        <Field id="account-id" kind="code" label="Your ID" autoComplete="username" readOnly value={fresh.id} onInput={() => undefined} />
        <input class={s.unseen} type="password" name="password" autoComplete="new-password" readOnly tabIndex={-1} aria-hidden="true" value={fresh.password} />
      </Form>
      <SaveButtons id={fresh.id} actions={actions} />
      <Panel tone="warn">
        <p class={s.warning}><Icon name="alert" size={20} /><span><b>We can't recover it for you.</b> We don't know who you are, so if you lose the ID or the password, the account is lost.</span></p>
      </Panel>
      <p class={s.small}>The ID is private: other players see only your call sign.</p>
    </Frame>
  );
}

function SaveButtons({ id, actions }: { readonly id: string; readonly actions: AccountActions }) {
  return (
    <div class={s.pair}>
      <Button id="copy-id" icon="copy" onClick={() => actions.copyId(id)}>Copy</Button>
      <Button id="download-id" icon="download" onClick={() => actions.downloadId(id)}>Download</Button>
    </div>
  );
}

function SignedIn(p: AccountScreenProps & { readonly account: Account }) {
  const { account, callsign, actions, onNewCallsign, onHistory, onBack, onTab, signedIn = 'main', failure } = p;
  const [view, setView] = useState(signedIn);
  const back = (): void => setView('main');
  if (view === 'password') return <ChangePassword account={account} actions={actions} failure={failure} onDone={back} />;
  if (view === 'delete') return <Delete actions={actions} failure={failure} onDone={back} />;
  return (
    <Frame id="account" title="Account" tab="account" onTab={onTab} onBack={onBack}>
      <Label>Call sign</Label>
      <div class={s.row}>
        <Panel class={s.grow} fillClass={s.card}>
          <Icon name="profile" size={22} />
          <span class={s.cardText}>
            <span class={s.name} id="account-name">{callsign}</span>
            <span class={s.small}>What other players see.</span>
          </span>
        </Panel>
        <IconButton icon="random" label="Draw another call sign" onClick={onNewCallsign} />
      </div>

      <Button id="open-history" icon="fight" block onClick={onHistory}>Match history</Button>

      <Label>Your ID</Label>
      <Panel fillClass={s.card}>
        <Icon name="key" size={22} />
        <span class={s.cardText}>
          <span class={s.id} id="account-id">{account.id}</span>
          <span class={s.small}>Private. You sign in with it and your password.</span>
        </span>
      </Panel>
      <SaveButtons id={account.id} actions={actions} />

      <Label>Security</Label>
      <div class={s.stack}>
        <Button id="change-password" icon="key" block onClick={() => setView('password')}>Change password</Button>
        <Button id="sign-out" icon="leave" block onClick={() => void actions.signOut(false)}>Sign out</Button>
        <Button id="sign-out-all" icon="leave" block onClick={() => void actions.signOut(true)}>Sign out on every device</Button>
        <Button id="delete-account" variant="danger" icon="close" block onClick={() => setView('delete')}>Delete account</Button>
      </div>
    </Frame>
  );
}

interface PartProps {
  readonly actions: AccountActions;
  readonly failure: Failure | undefined;
  readonly onDone: () => void;
}

function ChangePassword({ account, actions, failure, onDone }: PartProps & { readonly account: Account }) {
  const [password, setPassword] = useState('');
  const [next, setNext] = useState('');
  const form = useSend(failure);
  const submit = async (): Promise<void> => {
    if (await form.send(() => actions.changePassword(password, next))) onDone();
  };
  return (
    <Frame
      id="account"
      title="Change password"
      onBack={onDone}
      footer={<Button id="password-go" variant="primary" icon="confirm" block submits="password-form" disabled={form.busy}>{form.busy ? 'One moment…' : 'Change password'}</Button>}
    >
      <Form id="password-form" onSubmit={() => void submit()}>
        {/* Tells the password manager which login to update. */}
        <input class={s.unseen} type="text" name="username" autoComplete="username" readOnly tabIndex={-1} aria-hidden="true" value={account.id} />
        <Field id="old-password" kind="password" label="Current password" autoComplete="current-password" value={password} onInput={setPassword} />
        <Field id="next-password" kind="password" label="New password" autoComplete="new-password" hint={NEW_PASSWORD_HINT} value={next} onInput={setNext} />
        <Problem failure={form.failure} />
      </Form>
      <p class={s.small}>Your other devices will be signed out.</p>
    </Frame>
  );
}

function Delete({ actions, failure, onDone }: PartProps) {
  const [password, setPassword] = useState('');
  const form = useSend(failure);
  return (
    <Frame
      id="account"
      title="Delete account"
      onBack={onDone}
      footer={
        <>
          <Button onClick={onDone}>Keep it</Button>
          <Button id="delete-go" variant="danger" icon="close" submits="delete-form" disabled={form.busy || password === ''}>{form.busy ? 'One moment…' : 'Delete'}</Button>
        </>
      }
    >
      <p class={s.text}>Your ID, call sign, password and match history are removed at once, and this cannot be undone. Our safety copies forget them within seven days.</p>
      <Form id="delete-form" onSubmit={() => void form.send(() => actions.remove(password))}>
        <Field id="delete-password" kind="password" label="Your password, to confirm" autoComplete="current-password" value={password} onInput={setPassword} />
        <Problem failure={form.failure} />
      </Form>
    </Frame>
  );
}
