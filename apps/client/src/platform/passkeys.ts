import { browserSupportsWebAuthn, startAuthentication, startRegistration, WebAuthnError } from '@simplewebauthn/browser';
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser';

/** What the device answered, for the server; or why there is no answer. */
export type DeviceAnswer = { readonly ok: true; readonly answer: unknown } | { readonly ok: false; readonly error: 'passkey_cancelled' | 'passkey_exists' | 'passkey_failed' };

/** The device's passkeys: the finger, face or PIN prompt. The options come from our server as they are. */
export interface PasskeyDevice {
  make(options: unknown): Promise<DeviceAnswer>;
  use(options: unknown): Promise<DeviceAnswer>;
}

export function passkeysSupported(): boolean {
  return browserSupportsWebAuthn();
}

export const passkeyDevice: PasskeyDevice = {
  make: (options) => answered(startRegistration({ optionsJSON: options as PublicKeyCredentialCreationOptionsJSON })),
  use: (options) => answered(startAuthentication({ optionsJSON: options as PublicKeyCredentialRequestOptionsJSON })),
};

async function answered(asked: Promise<unknown>): Promise<DeviceAnswer> {
  try {
    return { ok: true, answer: await asked };
  } catch (e) {
    if (e instanceof WebAuthnError && e.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') return { ok: false, error: 'passkey_exists' };
    // Browsers answer the same to a closed prompt, a timeout and no passkey here, so that sites cannot tell.
    if (e instanceof Error && (e.name === 'NotAllowedError' || e.name === 'AbortError')) return { ok: false, error: 'passkey_cancelled' };
    return { ok: false, error: 'passkey_failed' };
  }
}
