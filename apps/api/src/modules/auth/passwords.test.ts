import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AppError } from '../../core/errors';
import { assertGoodPassword, hashPassword, verifyPassword } from './passwords';

const problem = (plain: string, words: string[] = [], field?: string) => {
  try {
    assertGoodPassword(plain, words, field);
    return null;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
};

describe('hashing', () => {
  it('uses Argon2id with 19 MiB, 2 passes and 1 lane', async () => {
    expect(await hashPassword('a fine long password')).toMatch(
      /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/,
    );
  });

  it('accepts only the exact password', async () => {
    const stored = await hashPassword('  Exact Pass phrase ');
    expect(await verifyPassword(stored, '  Exact Pass phrase ')).toBe(true);
    for (const near of ['Exact Pass phrase', '  exact pass phrase ', '  Exact Pass phrase'])
      expect(await verifyPassword(stored, near), near).toBe(false);
  });

  it('works as hard when there is no password', async () => {
    const stored = await hashPassword('a fine long password');
    const time = async (hash: string | null) => {
      const times: number[] = [];
      for (let i = 0; i < 9; i++) {
        const started = performance.now();
        expect(await verifyPassword(hash, 'something else')).toBe(false);
        times.push(performance.now() - started);
      }
      return times.sort((a, b) => a - b)[4]!;
    };
    const [real, missing] = [await time(stored), await time(null)];
    expect(missing).toBeGreaterThan(real / 2);
    expect(missing).toBeLessThan(real * 2);
  });
});

describe('assertGoodPassword', () => {
  it('has at least the 3000 most common passwords of 12 characters or more', () => {
    const list = readFileSync(new URL('./common-passwords.txt', import.meta.url), 'utf8')
      .split('\n')
      .filter(Boolean);
    expect(new Set(list).size).toBeGreaterThanOrEqual(3000);
    expect(list.every((entry) => entry.length >= 12)).toBe(true);
  });

  it.each(['password1234', 'PassWord1234', '123456789012', 'qwertyuiop123'])(
    'refuses the common %s',
    (plain) => {
      expect(problem(plain)).toMatchObject({
        status: 400,
        fields: { password: expect.stringContaining('Many people') },
      });
    },
  );

  it.each([
    'SentinelDesk2026!',
    'sentinel-desk-1',
    'S3ntinelD3sk!!',
    'Halden Security 1',
    'OMAR.haddad.99',
    'omaromaromar',
    '!!haddad123456',
    'oh.work-2026-oh.work',
    'ab12345678!!',
  ])('refuses %s, which is mostly a name', (plain) => {
    expect(
      problem(plain, [
        'Omar Haddad',
        'oh.work@halden.example',
        'ab12345678@halden.example',
        'Halden Security',
      ]),
    ).toMatchObject({
      status: 400,
      fields: { password: expect.stringContaining('mostly a name') },
    });
  });

  it.each([
    'correct horse omar battery',
    '7394 1850 2263',
    'كلمة مرور طويلة جدا',
    'halden is where the llamas sleep',
    ' spaces stay as typed ',
  ])('accepts %s', (plain) =>
    expect(problem(plain, ['Omar Haddad', 'omar@halden.example', 'Halden Security'])).toBeNull(),
  );

  it('checks the length and names the field', () => {
    expect(problem('short', [], 'newPassword')?.fields).toEqual({
      newPassword: 'Use at least 12 characters.',
    });
    expect(problem('ab '.repeat(43))?.fields).toEqual({ password: 'Use at most 128 characters.' });
  });
});
