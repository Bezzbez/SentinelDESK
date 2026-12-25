import { randomBytes } from 'node:crypto';
import { expect, it } from 'vitest';
import { decrypt, encrypt, keyId, type Keys } from './crypto';

const [one, two] = [randomBytes(32), randomBytes(32)];
const before: Keys = { SECRET_KEY: one, OLD_SECRET_KEYS: [] };
const after: Keys = { SECRET_KEY: two, OLD_SECRET_KEYS: [one] };

it('says which key it needs, and writes only with the one in use', () => {
  const old = encrypt(before, 'secret', 'a');
  expect(old.keyId).toBe(keyId(one));
  expect(decrypt(after, old, 'a')).toBe('secret');
  const fresh = encrypt(after, 'secret', 'a');
  expect(fresh.keyId).toBe(keyId(two));
  expect(() => decrypt(before, fresh, 'a')).toThrow(/not in the settings/);
  // Without a name, as before keys had one, each key is tried.
  expect(decrypt(after, { ...old, keyId: null }, 'a')).toBe('secret');
  expect(decrypt(after, { ...fresh, keyId: null }, 'a')).toBe('secret');
});

it('opens nothing that was changed, belongs to someone else or names another key', () => {
  const sealed = encrypt(before, 'secret', 'a');
  expect(() => decrypt(after, sealed, 'b')).toThrow();
  expect(() => decrypt(after, { ...sealed, keyId: null }, 'b')).toThrow();
  expect(() => decrypt(after, { ...sealed, keyId: keyId(two) }, 'a')).toThrow();
  for (const place of [0, 12, 28]) {
    const data = Uint8Array.from(sealed.data);
    data[place]! ^= 1;
    expect(() => decrypt(after, { ...sealed, data }, 'a')).toThrow();
  }
});

it('gives a key a name that does not hold any of it', () => {
  expect(keyId(one)).toMatch(/^[0-9a-f]{8}$/);
  expect(one.toString('hex')).not.toContain(keyId(one));
});
