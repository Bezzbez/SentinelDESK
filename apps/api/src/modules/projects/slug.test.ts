import { Slug } from '@sentineldesk/contracts';
import { expect, it } from 'vitest';
import { addressFrom, slugFrom } from './slug';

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
  ['A', 'a'],
  ['New', 'new'],
  ['../../me', 'me'],
])('starts an address with %j', (name, slug) => {
  expect(slugFrom(name)).toBe(slug);
});

it('is valid for the shortest and the longest names', () => {
  const long = ['a'.repeat(120), 'ab '.repeat(40), 'ß'.repeat(120), `${'x'.repeat(49)} y`];
  for (const name of ['A', '🚀', 'New', ...long]) {
    const address = addressFrom(name);
    expect(Slug.safeParse(address).success, address).toBe(true);
  }
});

it('ends differently every time', () => {
  const addresses = Array.from({ length: 50 }, () => addressFrom('Alpha'));
  for (const address of addresses) expect(address).toMatch(/^alpha-[b-df-hj-km-np-tv-xz2-9]{4}$/);
  // Two of 50 may be equal by chance, about once in 400 runs. Three pairs never are.
  expect(new Set(addresses).size).toBeGreaterThan(47);
});
