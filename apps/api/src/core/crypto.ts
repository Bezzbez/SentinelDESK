import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { sealKey, type SealKeys } from '@sentineldesk/database';

/** 256 random bits for sessions and email links. */
export const newToken = () => randomBytes(32).toString('base64url');

/** Only this hash is stored. A plain hash is enough because tokens are fully random. */
export const hashToken = (token: string) =>
  new Uint8Array(createHash('sha256').update(token).digest());

/** The key in use, and those it replaced, newest first. From the settings. */
export interface Keys {
  SECRET_KEY: Buffer<ArrayBuffer>;
  OLD_SECRET_KEYS: Buffer<ArrayBuffer>[];
}
/** Says which key something needs, and nothing about the key itself. The same as in the seals. */
export const keyId = (key: Buffer) => sealKey(key).id;

/** The first one makes new seals. The others only check old ones. */
export const sealKeysOf = ({ SECRET_KEY, OLD_SECRET_KEYS }: Keys): SealKeys => [
  sealKey(SECRET_KEY),
  ...OLD_SECRET_KEYS.map(sealKey),
];

export interface Encrypted {
  data: Uint8Array<ArrayBuffer>;
  /** Null for what was written before keys had names. */
  keyId: string | null;
}

/**
 * AES-256-GCM with the key in use: 12-byte nonce, 16-byte tag, then the text. `owner` ties it to
 * one person.
 */
export function encrypt({ SECRET_KEY: key }: Keys, text: string, owner: string): Encrypted {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce).setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return {
    data: new Uint8Array(Buffer.concat([nonce, cipher.getAuthTag(), body])),
    keyId: keyId(key),
  };
}

export function decrypt(keys: Keys, encrypted: Encrypted, owner: string): string {
  const all = [keys.SECRET_KEY, ...keys.OLD_SECRET_KEYS];
  if (encrypted.keyId !== null) {
    const key = all.find((one) => keyId(one) === encrypted.keyId);
    if (!key) throw new Error('This was encrypted with a key that is not in the settings.');
    return open(key, encrypted.data, owner);
  }
  for (const key of all.slice(0, -1))
    try {
      return open(key, encrypted.data, owner);
    } catch {
      // The tag says that it was another key, or that someone changed it. The last one decides.
    }
  return open(all.at(-1)!, encrypted.data, owner);
}

function open(key: Buffer, encrypted: Uint8Array, owner: string): string {
  const data = Buffer.from(encrypted);
  const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12), { authTagLength: 16 })
    .setAAD(Buffer.from(owner))
    .setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
}
