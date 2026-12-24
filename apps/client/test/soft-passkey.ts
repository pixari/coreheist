import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';

/** A tiny CBOR writer: only what an attestation without a certificate needs. */
function cbor(x: unknown): Buffer {
  const head = (type: number, n: number): Buffer => (n < 24 ? Buffer.from([(type << 5) | n]) : n < 256 ? Buffer.from([(type << 5) | 24, n]) : Buffer.from([(type << 5) | 25, n >> 8, n & 255]));
  if (typeof x === 'number') return x >= 0 ? head(0, x) : head(1, -1 - x);
  if (typeof x === 'string') return Buffer.concat([head(3, Buffer.byteLength(x)), Buffer.from(x)]);
  if (Buffer.isBuffer(x)) return Buffer.concat([head(2, x.length), x]);
  const entries = [...(x as Map<unknown, unknown>)];
  return Buffer.concat([head(5, entries.length), ...entries.flatMap(([k, v]) => [cbor(k), cbor(v)])]);
}

/** A device with one passkey, for tests: it answers what a browser would send. */
export class SoftPasskey {
  readonly #id = randomBytes(16);
  readonly #keys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  readonly #origin: string;
  /** Whether the device checked the finger, face or PIN. */
  verified = true;

  constructor(origin: string) {
    this.#origin = origin;
  }

  get id(): string {
    return this.#id.toString('base64url');
  }

  make(options: { challenge: string }): object {
    const { x, y } = this.#keys.publicKey.export({ format: 'jwk' });
    const key = cbor(new Map<number, unknown>([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(x ?? '', 'base64url')], [-3, Buffer.from(y ?? '', 'base64url')]]));
    const authData = Buffer.concat([this.#head(0x40), Buffer.alloc(16), Buffer.from([0, this.#id.length]), this.#id, key]);
    const attestationObject = cbor(new Map<string, unknown>([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData]]));
    return this.#answer({ clientDataJSON: this.#client('webauthn.create', options.challenge).toString('base64url'), attestationObject: attestationObject.toString('base64url') });
  }

  use(options: { challenge: string }): object {
    const client = this.#client('webauthn.get', options.challenge);
    const authenticatorData = this.#head(0);
    const signature = sign('sha256', Buffer.concat([authenticatorData, createHash('sha256').update(client).digest()]), this.#keys.privateKey);
    return this.#answer({ clientDataJSON: client.toString('base64url'), authenticatorData: authenticatorData.toString('base64url'), signature: signature.toString('base64url') });
  }

  #answer(response: object): object {
    return { id: this.id, rawId: this.id, type: 'public-key', clientExtensionResults: {}, response };
  }

  #client(type: string, challenge: string): Buffer {
    return Buffer.from(JSON.stringify({ type, challenge, origin: this.#origin, crossOrigin: false }));
  }

  #head(flags: number): Buffer {
    return Buffer.concat([createHash('sha256').update(new URL(this.#origin).hostname).digest(), Buffer.from([flags | 1 | (this.verified ? 4 : 0)]), Buffer.alloc(4)]);
  }
}
