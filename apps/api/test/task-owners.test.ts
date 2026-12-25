import { readFileSync } from 'node:fs';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createLab, evidenceUrl, type Lab } from '../src/modules/findings/testing';
import { withOwner } from '../src/modules/organizations/testing';
import { createHarness } from './harness';

/** Migration 0011: who owned a task, for tasks that are older than the table that remembers it. */

const h = createHarness();
let lab: Lab;
beforeEach(async () => {
  lab = await createLab(h);
});
afterAll(() => h.close());

const migration = new URL(
  '../../../packages/database/prisma/migrations/0011_task_owners/migration.sql',
  import.meta.url,
);
/** Runs the real statements on an organization without the new rows, and undoes everything. */
const fill = (findingId: string) =>
  withOwner(async (owner) => {
    const [, sql] = readFileSync(migration, 'utf8').split('-- Fill:');
    await owner.query('begin');
    try {
      const only = [lab.org.id];
      await owner.query('delete from task_ownership where organization_id = $1', only);
      await owner.query('delete from finding_involvement where organization_id = $1', only);
      await owner.query(`-- Fill:${sql}`);
      const ids = async (query: string, id: string) =>
        (await owner.query<{ id: string }>(query, [id])).rows.map((row) => row.id).sort();
      return {
        owners: await ids(
          'select membership_id as id from task_ownership where task_id = $1',
          lab.task.id,
        ),
        involved: await ids(
          `select membership_id as id from finding_involvement
           where finding_id = $1 and role = 'task_owner'`,
          findingId,
        ),
      };
    } finally {
      await owner.query('rollback');
    }
  });
const idsOf = (...people: { membershipId: string }[]) =>
  people.map(({ membershipId }) => membershipId).sort();
const give = async (to: { membershipId: string }) => {
  const { version } = await lab.taskNow();
  const body = { version, ownerId: to.membershipId };
  expect((await lab.admin.client.call('patch', lab.url, body)).status).toBe(200);
};
const reason = 'Decided in the weekly review.';
const notes = 'Asked for the report as another customer.';

describe('the owners of older tasks', () => {
  it('come from the audit trail, and count for open findings linked to them', async () => {
    const finding = await lab.createFinding({ task: null });
    await give(lab.manager);
    await give(lab.colleague);
    await lab.act(lab.admin, finding, 'task', { taskId: lab.task.id });
    const all = idsOf(lab.member, lab.manager, lab.colleague);
    expect(await fill(finding.id)).toEqual({ owners: all, involved: all });
  });

  it('count for a reopened finding only if it was linked after the last passed retest', async () => {
    await give(lab.colleague);
    const finding = await lab.createFinding({
      status: 'retest',
      task: { ...lab.task, ownerId: lab.colleague.membershipId },
    });
    const body = { result: 'passed', notes, evidenceUrl };
    await lab.act(lab.tester, finding, 'retests', body);
    await lab.act(lab.admin, finding, 'reopen', { reason });
    expect((await fill(finding.id)).involved).toEqual([]);

    for (const taskId of [null, lab.task.id])
      await lab.act(lab.admin, finding, 'task', { taskId, reason });
    expect((await fill(finding.id)).involved).toEqual(idsOf(lab.member, lab.colleague));
  });
});
