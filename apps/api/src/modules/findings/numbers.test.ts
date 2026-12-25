import type { TenantDb } from '@sentineldesk/database';
import { expect, it } from 'vitest';
import { newNumber } from './repository';

/** An organization with this many findings, in which every number up to `taken` is used. */
const organizationWith = (findingCount: number, taken = 0) => {
  let looks = 0;
  const db = {
    organization: { update: async () => ({ findingCount }) },
    finding: {
      findMany: async ({ where }: { where: { number: { in: number[] } } }) => {
        looks++;
        return where.number.in.filter((number) => number <= taken).map((number) => ({ number }));
      },
    },
  } as unknown as TenantDb;
  return { draw: () => newNumber(db, 'an-organization'), looks: () => looks };
};

it.each([
  [1, 4],
  [999, 4],
  [1_000, 5],
  [12_345, 6],
  [2_000_000, 8],
])('after %i findings a new number has %i digits', async (count, digits) => {
  const { draw, looks } = organizationWith(count);
  for (let i = 0; i < 20; i++) expect(String(await draw())).toHaveLength(digits);
  expect(looks()).toBe(20);
});

it('takes a digit more when all it draws are taken, and stops in the end', async () => {
  const full = organizationWith(1, 9_999);
  expect(String(await full.draw())).toHaveLength(5);
  expect(full.looks()).toBe(2);
  const impossible = organizationWith(1, 999_999_999);
  await expect(impossible.draw()).rejects.toThrow('No free number');
  expect(impossible.looks()).toBe(6);
});
