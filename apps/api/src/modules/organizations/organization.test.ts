import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { auditOf, createTeam, withBrokenAudit } from './testing';

const h = createHarness();
let team: Awaited<ReturnType<typeof createTeam>>;
beforeEach(async () => {
  team = await createTeam(h);
});
afterAll(() => h.close());

const update = (body: object) => team.admin.client.call('patch', `/orgs/${team.org.slug}`, body);

describe('organization settings', () => {
  it('saves the change with its audit event', async () => {
    const offset = await update({ timeZone: '+05:00', version: 1 });
    expect(offset.status, 'an offset is not a place').toBe(400);
    const res = await update({ name: 'New name', timeZone: 'Europe/Stockholm', version: 1 });
    expect(res.body).toEqual({
      name: 'New name',
      slug: team.org.slug,
      timeZone: 'Europe/Stockholm',
      version: 2,
    });
    expect(await auditOf(h, team.org)).toMatchObject([
      {
        action: 'organization.updated',
        recordType: 'organization',
        recordId: team.org.id,
        actorId: team.admin.membershipId,
        actorName: team.admin.user.name,
        changes: {
          name: { from: team.org.name, to: 'New name' },
          timeZone: { from: 'UTC', to: 'Europe/Stockholm' },
        },
      },
    ]);
  });

  it('refuses an old version', async () => {
    await update({ name: 'First', version: 1 });
    const res = await update({ name: 'Second', version: 1 });
    expect([res.status, res.body.error.code]).toEqual([409, 'CHANGED_MEANWHILE']);
  });

  it('lets only one of two parallel edits win', async () => {
    const both = await Promise.all([
      update({ name: 'One', version: 1 }),
      update({ name: 'Two', version: 1 }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await auditOf(h, team.org)).toHaveLength(1);
  });

  it('records nothing when nothing changes', async () => {
    const res = await update({ name: team.org.name, version: 1 });
    expect(res.body.version).toBe(1);
    expect(await auditOf(h, team.org)).toEqual([]);
  });

  it.each([{ slug: 'taken' }, { organizationId: crypto.randomUUID() }, { status: 'suspended' }])(
    'rejects the extra field %o',
    async (extra) => {
      expect((await update({ name: 'X', version: 1, ...extra })).status).toBe(400);
    },
  );

  it('is undone when the audit event cannot be saved', async () => {
    const res = await withBrokenAudit(`organization_id = '${team.org.id}'`, () =>
      update({ name: 'Never saved', version: 1 }),
    );
    expect(res.status).toBe(500);
    const now = await team.admin.client.call('get', `/orgs/${team.org.slug}`);
    expect(now.body).toMatchObject({ name: team.org.name, version: 1 });
  });
});
