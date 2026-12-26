import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { hash, verify } from '@node-rs/argon2';
import { invalid } from '../../core/errors';

/** 19 MiB, 2 passes, 1 lane. The library's default variant is Argon2id; a test checks it. */
export const argon2Cost = { memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };

const costNow = `$argon2id$v=19$m=${argon2Cost.memoryCost},t=${argon2Cost.timeCost},p=${argon2Cost.parallelism}$`;
/** It was made before the cost above was raised. Only a correct password can renew it. */
export const isOldHash = (stored: string) => !stored.startsWith(costNow);

export const hashPassword = (plain: string): Promise<string> => hash(plain, argon2Cost);

/** Stands in for a missing password, so "no such account" costs as much as "wrong password". */
const decoy = hashPassword(randomUUID());

export async function verifyPassword(stored: string | null, plain: string): Promise<boolean> {
  const matches = await verify(stored ?? (await decoy), plain);
  return matches && stored !== null;
}

/** Source and license: common-passwords.NOTICE.txt */
const common = new Set(
  readFileSync(new URL('./common-passwords.txt', import.meta.url), 'utf8')
    .split('\n')
    .filter(Boolean),
);

const plainForm = (text: string) => text.normalize('NFKD').toLowerCase();
const letters = (text: string) => plainForm(text).replace(/[^\p{L}]/gu, '');
const lettersAndDigits = (text: string) => plainForm(text).replace(/[^\p{L}\p{N}]/gu, '');
const lookalikes: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '!': 'i',
  '3': 'e',
  '4': 'a',
  '@': 'a',
  '5': 's',
  $: 's',
  '7': 't',
};
const lettersMeant = (text: string) =>
  letters(text.replace(/[01!34@5$7]/g, (c) => lookalikes[c] ?? c));

/** "Omar Haddad" gives itself, Omar and Haddad. Of an email, only the part before the @ counts. */
function contextWords(words: string[]): string[] {
  return ['SentinelDesk', 'Sentinel', ...words].flatMap((word) => {
    const name = word.split('@')[0]!;
    return [name, ...name.split(/[^\p{L}\p{M}]+/u)];
  });
}

/** True when the words make up at least half of the password, seen in this form. */
function isMainly(form: (text: string) => string, plain: string, words: string[]): boolean {
  const text = form(plain);
  const longestFirst = words
    .map(form)
    .filter((word) => word.length >= 3)
    .sort((a, b) => b.length - a.length);
  const rest = longestFirst
    .reduce((left, word) => left.replaceAll(word, ' '), text)
    .replaceAll(' ', '');
  return rest.length < text.length && rest.length * 2 <= text.length;
}

/** `words` are what an attacker would try first: the person's name, email and organizations. */
export function assertGoodPassword(plain: string, words: string[], field = 'password'): void {
  const refuse = (message: string) => invalid(message, { [field]: message });
  if (plain.length < 12) throw refuse('Use at least 12 characters.');
  if (plain.length > 128) throw refuse('Use at most 128 characters.');
  if (common.has(plain.toLowerCase()))
    throw refuse('Many people use this password, so it is easy to guess. Choose another one.');
  const context = contextWords(words);
  // Letters alone: digits and symbols around a name are padding, not strength.
  if ([letters, lettersMeant, lettersAndDigits].some((form) => isMainly(form, plain, context)))
    throw refuse('This is mostly a name that is easy to guess. Choose a password without it.');
}
