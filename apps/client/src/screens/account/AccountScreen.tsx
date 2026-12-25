import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Button, Field, Icon, IconButton, Panel, Segmented } from '../../ui/index.ts';
import type { Account, Failure, Proof } from '../../platform/account.ts';
import { Frame, Label } from '../frame/Frame.tsx';
import type { MainTab } from '../frame/Frame.tsx';
import { ratingText, SETTLED_AFTER } from '../../match/rating.ts';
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
  changePassword(proof: Proof, newPassword: string): Promise<Failure | null>;
  remove(proof: Proof): Promise<Failure | null>;
  passkeySignIn(): Promise<Failure | null>;
  addPasskey(proof: Proof): Promise<Failure | null>;
  removePasskey(id: string): Promise<void>;
  copyId(id: string): void;
  downloadId(id: string): void;
  /** The player has saved the ID of the new account. */
  saved(): void;
}

export type SignedOutView = 'new' | 'signIn';
export type SignedInView = 'main' | 'password' | 'passkeys' | 'delete';

export interface AccountScreenProps {
  /** Null when signed out; undefined until known. */
  readonly account: Account | null | undefined;
  readonly fresh: FreshAccount | null;
  /** This browser can use passkeys. */
  readonly canPasskey: boolean;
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

function SignedOut({ canPasskey, callsign, actions, onBack, onTab, signedOut = 'new', failure }: AccountScreenProps) {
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
          {canPasskey && (
            <>
              <Button id="passkey-sign-in" icon="passkey" block disabled={form.busy} onClick={() => void form.send(actions.passkeySignIn)}>Use a passkey</Button>
              <p class={s.small}>If you added one, your finger, face or device PIN is enough: no ID and no password.</p>
            </>
          )}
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
  const { account, canPasskey, callsign, actions, onNewCallsign, onHistory, onBack, onTab, signedIn = 'main', failure } = p;
  const [view, setView] = useState(signedIn);
  const back = (): void => setView('main');
  const part: PartProps = { account, actions, failure, canProve: canPasskey && account.passkeys.length > 0, onDone: back };
  if (view === 'password') return <ChangePassword {...part} />;
  if (view === 'passkeys') return <Passkeys {...part} canPasskey={canPasskey} />;
  if (view === 'delete') return <Delete {...part} />;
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

      <Panel fillClass={s.card}>
        <Icon name="rank" size={22} />
        <span class={s.cardText}>
          <span class={s.name} id="account-rating">Rating {ratingText(account.rating)}</span>
          <span class={s.small}>
            {account.rating.matches < SETTLED_AFTER
              ? `Uncertain until you finish ${SETTLED_AFTER} rated matches: ${account.rating.matches} so far. Online matches against other accounts count.`
              : `${account.rating.matches} rated matches.`}
          </span>
        </span>
      </Panel>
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
        {(canPasskey || account.passkeys.length > 0) && <Button id="passkeys" icon="passkey" block onClick={() => setView('passkeys')}>Passkeys</Button>}
        <Button id="sign-out" icon="leave" block onClick={() => void actions.signOut(false)}>Sign out</Button>
        <Button id="sign-out-all" icon="leave" block onClick={() => void actions.signOut(true)}>Sign out on every device</Button>
        <Button id="delete-account" variant="danger" icon="close" block onClick={() => setView('delete')}>Delete account</Button>
      </div>
    </Frame>
  );
}

interface PartProps {
  readonly account: Account;
  readonly actions: AccountActions;
  readonly failure: Failure | undefined;
  /** The player can confirm with a passkey instead of the password. */
  readonly canProve: boolean;
  readonly onDone: () => void;
}

/** The password or a passkey, before something that matters. With a passkey the device asks when the form is sent. */
function useProof(canProve: boolean) {
  const [password, setPassword] = useState('');
  const [withPasskey, setWithPasskey] = useState(false);
  const proof: Proof = withPasskey ? 'passkey' : { password };
  return {
    proof,
    ready: withPasskey || password !== '',
    clear: () => setPassword(''),
    field: (id: string, label: string) => (
      <>
        {withPasskey
          ? <p class={s.text}>Your device will ask for your finger, face or PIN.</p>
          : <Field id={id} kind="password" label={label} autoComplete="current-password" value={password} onInput={setPassword} />}
        {canProve && <Button id="proof-switch" icon={withPasskey ? 'key' : 'passkey'} onClick={() => setWithPasskey(!withPasskey)}>{withPasskey ? 'Use the password' : 'Use a passkey instead'}</Button>}
      </>
    ),
  };
}

function ChangePassword({ account, actions, failure, canProve, onDone }: PartProps) {
  const owner = useProof(canProve);
  const [next, setNext] = useState('');
  const form = useSend(failure);
  const submit = async (): Promise<void> => {
    if (await form.send(() => actions.changePassword(owner.proof, next))) onDone();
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
        {owner.field('old-password', 'Current password')}
        <Field id="next-password" kind="password" label="New password" autoComplete="new-password" hint={NEW_PASSWORD_HINT} value={next} onInput={setNext} />
        <Problem failure={form.failure} />
      </Form>
      <p class={s.small}>Your other devices will be signed out.</p>
    </Frame>
  );
}

/** Adding a passkey needs the password (or another passkey): an open session alone must not open the account for good. */
function Passkeys({ account, actions, failure, canProve, canPasskey, onDone }: PartProps & { readonly canPasskey: boolean }) {
  const owner = useProof(canProve);
  const form = useSend(failure);
  const [removing, setRemoving] = useState<string | null>(null);
  const add = async (): Promise<void> => {
    if (await form.send(() => actions.addPasskey(owner.proof))) owner.clear();
  };
  return (
    <Frame
      id="account"
      title="Passkeys"
      onBack={onDone}
      footer={canPasskey && <Button id="passkey-add" variant="primary" icon="passkey" block submits="passkey-form" disabled={form.busy || !owner.ready}>{form.busy ? 'One moment…' : 'Add a passkey'}</Button>}
    >
      <p class={s.text}>A passkey signs you in with your finger, face or device PIN. If you forget the password, it lets you set a new one.</p>
      {account.passkeys.length > 0 && (
        <ul class={s.list} aria-label="Your passkeys">
          {account.passkeys.map((k, i) => (
            <li key={k.id} class={s.row}>
              <Panel class={s.grow} fillClass={s.card}>
                <Icon name="passkey" size={22} />
                <span class={s.cardText}>
                  <span class={s.name}>Passkey {i + 1}</span>
                  <span class={s.small}>Added {new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(k.createdAt)}</span>
                </span>
              </Panel>
              {removing === k.id
                ? <Button variant="danger" onClick={() => { setRemoving(null); void actions.removePasskey(k.id); }}>Remove</Button>
                : <IconButton icon="close" label={`Remove passkey ${i + 1}`} onClick={() => setRemoving(k.id)} />}
            </li>
          ))}
        </ul>
      )}
      {canPasskey && (
        <Form id="passkey-form" onSubmit={() => void add()}>
          {owner.field('passkey-password', 'Your password, to add a passkey')}
          <Problem failure={form.failure} />
        </Form>
      )}
    </Frame>
  );
}

function Delete({ actions, failure, canProve, onDone }: PartProps) {
  const owner = useProof(canProve);
  const form = useSend(failure);
  return (
    <Frame
      id="account"
      title="Delete account"
      onBack={onDone}
      footer={
        <>
          <Button onClick={onDone}>Keep it</Button>
          <Button id="delete-go" variant="danger" icon="close" submits="delete-form" disabled={form.busy || !owner.ready}>{form.busy ? 'One moment…' : 'Delete'}</Button>
        </>
      }
    >
      <p class={s.text}>Your ID, call sign, password, passkeys and match history are removed at once, and this cannot be undone. Our safety copies forget them within seven days.</p>
      <Form id="delete-form" onSubmit={() => void form.send(() => actions.remove(owner.proof))}>
        {owner.field('delete-password', 'Your password, to confirm')}
        <Problem failure={form.failure} />
      </Form>
    </Frame>
  );
}
