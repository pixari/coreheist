import { describe, expect, it, vi } from 'vitest';
import { createAccount } from '../src/app/account.ts';
import { accountApi } from '../src/platform/account.ts';
import type { AccountApi, Answer } from '../src/platform/account.ts';
import type { PasskeyDevice } from '../src/platform/passkeys.ts';
import { failureText } from '../src/screens/account/words.ts';

const ACCOUNT = { id: '7K4M-Q2XP-9T3D', name: 'Silent Fox 27', createdAt: 1, rating: { value: 1000, matches: 0 }, passkeys: [] };
const yes: Answer = { ok: true, account: ACCOUNT };
const out: Answer = { ok: true, account: null };

function setup(over: Partial<AccountApi> = {}) {
  const api = { current: vi.fn(async () => out), create: vi.fn(async () => yes), signIn: vi.fn(async () => yes), signOut: vi.fn(async () => out), rename: vi.fn(async () => yes), changePassword: vi.fn(async () => yes), remove: vi.fn(async () => out), passkeySignIn: vi.fn(async () => yes), addPasskey: vi.fn(async () => yes), removePasskey: vi.fn(async () => yes), ...over };
  const toast = vi.fn();
  return { api, toast, ...createAccount(api, () => 'Lone Wolf 11', toast) };
}

const NO_DEVICE: PasskeyDevice = { make: async () => ({ ok: false, error: 'passkey_failed' }), use: async () => ({ ok: false, error: 'passkey_failed' }) };

describe('account on this device', () => {
  it('is unknown until the server answers', async () => {
    const { model } = setup({ current: async () => yes });
    expect(model.current.value).toBeUndefined();
    await vi.waitFor(() => expect(model.current.value).toEqual(ACCOUNT));
  });

  it('a new account keeps the guest call sign, and its ID stays up until saved', async () => {
    const { api, model, actions } = setup();
    expect(await actions.create('a fox in the fog')).toBeNull();
    expect(api.create).toHaveBeenCalledWith('a fox in the fog', 'Lone Wolf 11');
    expect(model.fresh.value).toEqual({ id: ACCOUNT.id, password: 'a fox in the fog' });
    actions.saved();
    expect(model.fresh.value).toBeNull();
    expect(model.current.value).toEqual(ACCOUNT);
  });

  it('a failure says why and changes nothing', async () => {
    const { model, actions } = setup({ current: async () => yes, changePassword: async () => ({ ok: false, error: 'wrong_credentials' }) });
    await vi.waitFor(() => expect(model.current.value).toEqual(ACCOUNT));
    expect(await actions.changePassword({ password: 'x' }, 'y')).toMatchObject({ error: 'wrong_credentials' });
    expect(model.current.value).toEqual(ACCOUNT);
  });

  it('notices being signed out from another device', async () => {
    const { model, rename } = setup({ current: async () => yes, rename: async () => ({ ok: false, error: 'signed_out' }) });
    await vi.waitFor(() => expect(model.current.value).toEqual(ACCOUNT));
    await rename();
    expect(model.current.value).toBeNull();
  });
});

describe('account requests', () => {
  it('tell apart no network, no accounts and a refusal', async () => {
    expect(await accountApi(async () => { throw new TypeError('failed'); }, NO_DEVICE).current()).toEqual({ ok: false, error: 'offline' });
    expect(await accountApi(async () => new Response('<!doctype html>'), NO_DEVICE).current()).toEqual({ ok: false, error: 'unavailable' });
    const limited = new Response('{"error":"too_many","retryAfter":300}', { status: 429 });
    expect(await accountApi(async () => limited, NO_DEVICE).signIn('a', 'b')).toEqual({ ok: false, error: 'too_many', retryAfter: 300 });
  });
  it('failures are put into words', () => {
    expect(failureText({ error: 'too_many', retryAfter: 300 })).toContain('Wait 5 minutes');
    expect(failureText({ error: 'wrong_credentials' }, true)).toContain('The ID or the password');
    expect(failureText({ error: 'something new' })).toMatch(/did not work/);
  });

  it('with a passkey: the server asks, the device answers, the server decides', async () => {
    const calls: [string, unknown][] = [];
    const server = async (url: string, init: RequestInit): Promise<Response> => {
      calls.push([`${init.method ?? ''} ${url}`, JSON.parse(String(init.body ?? 'null'))]);
      return new Response(JSON.stringify(/options|confirm|passkey$/.test(url) ? { options: url } : { account: ACCOUNT }));
    };
    const device: PasskeyDevice = { make: async (o) => ({ ok: true, answer: `made for ${String(o)}` }), use: async (o) => ({ ok: true, answer: `used for ${String(o)}` }) };
    const api = accountApi(server, device);
    expect(await api.addPasskey('passkey')).toEqual(yes);
    expect(calls).toEqual([
      ['POST /api/account/confirm', {}],
      ['POST /api/account/passkeys/options', { passkey: 'used for /api/account/confirm' }],
      ['POST /api/account/passkeys', { made: 'made for /api/account/passkeys/options' }],
    ]);
    calls.length = 0;
    // A closed prompt stops there: nothing more is sent.
    expect(await accountApi(server, NO_DEVICE).passkeySignIn()).toEqual({ ok: false, error: 'passkey_failed' });
    expect(calls).toHaveLength(1);
  });
});
