import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/** 256 random bits for sessions and email links. */
export const newToken = () => randomBytes(32).toString('base64url');

/** Only this hash is stored. A plain hash is enough because tokens are fully random. */
export const hashToken = (token: string) =>
  new Uint8Array(createHash('sha256').update(token).digest());

/** AES-256-GCM: 12-byte nonce, 16-byte tag, then the text. `owner` ties it to one person. */
export function seal(key: Buffer, text: string, owner: string): Uint8Array<ArrayBuffer> {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce).setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return new Uint8Array(Buffer.concat([nonce, cipher.getAuthTag(), body]));
}

export function unseal(key: Buffer, sealed: Uint8Array, owner: string): string {
  const data = Buffer.from(sealed);
  const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
    .setAAD(Buffer.from(owner))
    .setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
}
