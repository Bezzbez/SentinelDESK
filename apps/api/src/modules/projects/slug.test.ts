import { Slug } from '@sentineldesk/contracts';
import { expect, it } from 'vitest';
import { firstFree, slugFrom } from './slug';

it.each([
  ['Tenant Isolation', 'tenant-isolation'],
  ['  Q3 — Login & 2FA!  ', 'q3-login-2fa'],
  ['Málaga Ænima Straße Łódź Đorđe', 'malaga-aenima-strasse-lodz-dorde'],
  ['İstanbul ılık', 'istanbul-ilik'],
  ['Проект Alpha', 'alpha'],
  ['Проект', 'project'],
  ['安全審査', 'project'],
  ['مشروع', 'project'],
  ['🚀', 'project'],
  ['---', 'project'],
  ['A', 'project-a'],
  ['7', 'project-7'],
  ['New', 'project-new'],
  ['Édit', 'project-edit'],
  ['Newer', 'newer'],
  ['../../me', 'me'],
])('makes an address from %j', (name, slug) => {
  expect(slugFrom(name)).toBe(slug);
});

it('stays valid for the longest names, with a number after it', () => {
  for (const name of ['a'.repeat(120), 'ab '.repeat(40), 'ß'.repeat(120), `${'x'.repeat(49)} y`]) {
    const slug = slugFrom(name);
    expect(Slug.safeParse(slug).success, slug).toBe(true);
    expect(Slug.safeParse(`${slug}-99999`).success, slug).toBe(true);
  }
});

it('takes the first free number', () => {
  expect(firstFree('alpha', new Set(['alphabet']))).toBe('alpha');
  expect(firstFree('alpha', new Set(['alpha', 'alpha-3']))).toBe('alpha-2');
  expect(firstFree('alpha', new Set(['alpha', 'alpha-2', 'alpha-3']))).toBe('alpha-4');
});
