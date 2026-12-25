import { describe, expect, it } from 'vitest';
import { PASSWORD, start } from './live-server.ts';
import { SoftPasskey } from './soft-passkey.ts';

const NEW = 'un gufo sopra il tetto';
type Body = { account?: { id: string; passkeys: { id: string; createdAt: number }[] }; options?: { challenge: string; allowCredentials?: { id: string }[] }; error?: string };

/** A signed-in player, and shorthands over the real server. */
async function setup() {
  const { base, call, player } = await start();
  const ada = await player();
  const ask = async (method: string, path: string, body?: unknown, headers: Record<string, string> = ada.headers) => {
    const r = await call(method, path, headers, body);
    return { ...r, body: r.body as Body };
  };
  const challenge = async (path: string, headers?: Record<string, string>) => (await ask('POST', path, {}, headers)).body.options!;
  const add = async (device: SoftPasskey, headers: Record<string, string> = ada.headers) => {
    const { options } = (await ask('POST', '/api/account/passkeys/options', { password: PASSWORD }, headers)).body;
    return ask('POST', '/api/account/passkeys', { made: device.make(options!) }, headers);
  };
  return { base, ada, player, ask, challenge, add, device: new SoftPasskey(base) };
}

describe('passkeys', () => {
  it('sign in without the ID, and set a new password without the old one', async () => {
    const { ada, ask, challenge, add, device } = await setup();
    const added = await add(device);
    expect(added.status).toBe(201);
    expect(added.body.account!.passkeys.map((p) => p.id)).toEqual([device.id]);

    const options = await challenge('/api/session/passkey', {});
    expect(options.allowCredentials ?? []).toEqual([]);
    const signedIn = await ask('POST', '/api/session', { passkey: device.use(options) }, {});
    expect(signedIn.status).toBe(200);
    expect(signedIn.body.account!.id).toBe(ada.id);
    const headers = { cookie: signedIn.cookie };

    const confirm = await challenge('/api/account/confirm', headers);
    expect(confirm.allowCredentials).toMatchObject([{ id: device.id }]);
    expect((await ask('POST', '/api/account/password', { passkey: device.use(confirm), newPassword: NEW }, headers)).status).toBe(200);
    expect((await ask('POST', '/api/session', { id: ada.id, password: PASSWORD }, {})).status).toBe(401);
    expect((await ask('POST', '/api/session', { id: ada.id, password: NEW }, {})).status).toBe(200);
  });

  it('need more than an open session to be added', async () => {
    const { ask, device } = await setup();
    expect((await ask('POST', '/api/account/passkeys/options', {})).status).toBe(401);
    expect((await ask('POST', '/api/account/passkeys/options', { password: 'not the password' })).body.error).toBe('wrong_credentials');
    expect((await ask('POST', '/api/account/passkeys', { made: device.make({ challenge: 'made-up' }) })).body.error).toBe('wrong_passkey');
    expect((await ask('POST', '/api/account/passkeys/options', { password: PASSWORD }, {})).body.error).toBe('signed_out');
  });

  it('answer each challenge once, and only for what it was given', async () => {
    const { ask, challenge, add, device } = await setup();
    await add(device);
    const signIn = await challenge('/api/session/passkey', {});
    // A sign-in challenge confirms nothing, and a confirmation signs nobody in.
    expect((await ask('DELETE', '/api/account', { passkey: device.use(signIn) })).status).toBe(401);
    expect((await ask('POST', '/api/session', { passkey: device.use(await challenge('/api/account/confirm')) }, {})).status).toBe(401);
    const answer = device.use(signIn);
    expect((await ask('POST', '/api/session', { passkey: answer }, {})).status).toBe(200);
    expect((await ask('POST', '/api/session', { passkey: answer }, {})).status).toBe(401);
  });

  it('refuse another site, a device that checked nobody, and another account', async () => {
    const { ask, challenge, add, device, player } = await setup();
    await add(device);
    const fake = new SoftPasskey('https://elsewhere.example');
    expect((await add(fake)).status).toBe(400);
    device.verified = false;
    expect((await ask('POST', '/api/session', { passkey: device.use(await challenge('/api/session/passkey', {})) }, {})).status).toBe(401);
    device.verified = true;
    const { headers } = await player();
    expect((await ask('DELETE', '/api/account', { passkey: device.use(await challenge('/api/account/confirm', headers)) }, headers)).status).toBe(401);
    for (const junk of [null, 'x', {}, { id: device.id }, { id: device.id, response: 3 }]) {
      expect((await ask('POST', '/api/session', { passkey: junk }, {})).body.error).toBe('wrong_passkey');
    }
  });

  it('go when removed, by their owner only, and with the account', async () => {
    const { ask, challenge, add, device, player } = await setup();
    await add(device);
    const { headers } = await player();
    await ask('DELETE', '/api/account/passkeys', { id: device.id }, headers);
    expect((await ask('GET', '/api/account')).body.account!.passkeys).toHaveLength(1);
    expect((await ask('DELETE', '/api/account/passkeys', { id: device.id })).body.account!.passkeys).toEqual([]);
    const signIn = async () => (await ask('POST', '/api/session', { passkey: device.use(await challenge('/api/session/passkey', {})) }, {})).status;
    expect(await signIn()).toBe(401);
    await add(device);
    expect(await signIn()).toBe(200);
    expect((await ask('DELETE', '/api/account', { passkey: device.use(await challenge('/api/account/confirm')) })).status).toBe(200);
    expect(await signIn()).toBe(401);
  });
});
