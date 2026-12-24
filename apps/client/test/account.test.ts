import { describe, expect, it, vi } from 'vitest';
import { createAccount } from '../src/app/account.ts';
import { accountApi } from '../src/platform/account.ts';
import type { AccountApi, Answer } from '../src/platform/account.ts';
import { failureText } from '../src/screens/account/words.ts';

const ACCOUNT = { id: '7K4M-Q2XP-9T3D', name: 'Silent Fox 27', createdAt: 1 };
const yes: Answer = { ok: true, account: ACCOUNT };
const out: Answer = { ok: true, account: null };

function setup(over: Partial<AccountApi> = {}) {
  const api = { current: vi.fn(async () => out), create: vi.fn(async () => yes), signIn: vi.fn(async () => yes), signOut: vi.fn(async () => out), rename: vi.fn(async () => yes), changePassword: vi.fn(async () => yes), remove: vi.fn(async () => out), ...over };
  const toast = vi.fn();
  return { api, toast, ...createAccount(api, () => 'Lone Wolf 11', toast) };
}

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
    expect(await actions.changePassword('x', 'y')).toMatchObject({ error: 'wrong_credentials' });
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
    expect(await accountApi(async () => { throw new TypeError('failed'); }).current()).toEqual({ ok: false, error: 'offline' });
    expect(await accountApi(async () => new Response('<!doctype html>')).current()).toEqual({ ok: false, error: 'unavailable' });
    const limited = new Response('{"error":"too_many","retryAfter":300}', { status: 429 });
    expect(await accountApi(async () => limited).signIn('a', 'b')).toEqual({ ok: false, error: 'too_many', retryAfter: 300 });
  });
  it('failures are put into words', () => {
    expect(failureText({ error: 'too_many', retryAfter: 300 })).toContain('Wait 5 minutes');
    expect(failureText({ error: 'wrong_credentials' }, true)).toContain('The ID or the password');
    expect(failureText({ error: 'something new' })).toMatch(/did not work/);
  });
});
