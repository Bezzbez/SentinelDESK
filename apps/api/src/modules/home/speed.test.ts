import pg from 'pg';
import { afterAll, expect, it, vi } from 'vitest';
import { createHarness } from '../../../test/harness';
import { createLab } from '../findings/testing';

const h = createHarness();
afterAll(() => h.close());

/** Each question to the database is a trip there and back, whatever the size of the organization. */
it('asks the database a limited number of questions, however much there is to show', async () => {
  const lab = await createLab(h);
  for (const severity of ['critical', 'high', 'medium'] as const) {
    const task = await h.createTask(lab.org, lab.project, lab.member, { endsIn: -2 });
    await lab.createFinding({ severity, task, dueIn: -5 });
    await lab.createFinding({ severity, task: null });
    await lab.createFinding({ severity, status: 'retest' });
  }
  const query = vi.spyOn(pg.Client.prototype, 'query');
  for (const by of [lab.admin, lab.manager, lab.member]) {
    query.mockClear();
    const res = await by.client.call('get', `${lab.base}/home`);
    expect(res.status).toBe(200);
    expect(res.body.attention.total).toBeGreaterThan(3);
    // Above zero shows that the counting itself works.
    expect(query.mock.calls.length).toBeGreaterThan(10);
    expect(query.mock.calls.length).toBeLessThan(70);
  }
  query.mockRestore();
});
