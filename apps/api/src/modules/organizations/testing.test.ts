import { afterAll, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { requireTestDatabase, withOwner } from './testing';

const h = createHarness();
afterAll(() => h.close());

describe('the test database', () => {
  it('is where both connections really go', async () => {
    const wanted = requireTestDatabase(process.env);
    const query = 'select current_database() as name, current_user as who';
    const owner = await withOwner((o) => o.query<{ name: string; who: string }>(query));
    const api = await h.db.forPlatform((t) =>
      (t as unknown as { $queryRawUnsafe(sql: string): Promise<unknown> }).$queryRawUnsafe(query),
    );
    expect(owner.rows).toEqual([
      { name: wanted, who: expect.not.stringMatching(/^sentinel_app$/) },
    ]);
    expect(api).toEqual([{ name: wanted, who: 'sentinel_app' }]);
  });

  const at = (name: string) => `postgresql://user@localhost:5432/${name}`;
  it.each([
    ['the owner uses the real one', at('sentineldesk_test_orgs'), at('sentineldesk')],
    ['the API uses the real one', at('sentineldesk'), at('sentineldesk_test_orgs')],
    [
      'it belongs to another run',
      at('sentineldesk_test_accounts'),
      at('sentineldesk_test_accounts'),
    ],
    ['the owner is missing', at('sentineldesk_test_orgs'), undefined],
  ])('is refused when %s', (_name, DATABASE_URL, DATABASE_OWNER_URL) => {
    expect(() =>
      requireTestDatabase({ TEST_DB: 'orgs', DATABASE_URL, DATABASE_OWNER_URL }),
    ).toThrow(/must point at sentineldesk_test_orgs/);
  });
});
