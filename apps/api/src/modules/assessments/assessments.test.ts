import type { AssessmentReport } from '@sentineldesk/contracts';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import type { Person } from '../organizations/testing';
import { eventsOf, refusal, replaced, whileLocked } from '../projects/testing';
import { createLab, day, type Lab } from '../findings/testing';

const h = createHarness();
/** Counts straight from the tables, as their owner, without any of the API's code. */
const raw = new pg.Client({ connectionString: process.env.DATABASE_OWNER_URL });
let lab: Lab;
beforeAll(() => raw.connect());
beforeEach(async () => {
  lab = await createLab(h);
});
afterAll(async () => {
  await raw.end();
  await h.close();
});

const url = (id: string, more = '') => `${lab.base}/assessments/${id}${more}`;
const call = (by: Person, method: 'get' | 'post' | 'patch', path: string, body?: object) =>
  by.client.call(method, path, body);
const create = (body: object = {}, by = lab.auditor) =>
  call(by, 'post', `${lab.base}/assessments`, {
    name: 'Spring review',
    startsOn: day(0),
    endsOn: day(9),
    ...body,
  });
const ready = () => ({
  scope: 'Only the staging copy of the API.',
  authorizedBy: 'Head of Engineering',
  systemIds: [lab.system.id],
});
const move = (id: string, status: string, version: number) =>
  call(lab.auditor, 'post', url(id, '/status'), { status, version });

describe('an assessment', () => {
  it('starts as a draft in which its creator takes part, and is recorded', async () => {
    const res = await create({ ...ready(), participantIds: [lab.tester.membershipId] });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject({
      name: 'Spring review',
      status: 'draft',
      systems: [{ id: lab.system.id }],
      findings: { open: 0, total: 0 },
      may: { manage: true, addFinding: false, report: true },
      version: 1,
    });
    const ids = res.body.participants.map((one: { id: string }) => one.id).sort();
    expect(ids).toEqual([lab.auditor.membershipId, lab.tester.membershipId].sort());
    expect(await eventsOf(h, lab.org, res.body.id)).toMatchObject([
      { action: 'assessment.created', actorId: lab.auditor.membershipId },
    ]);
    // Someone who only takes part sees who authorized it, and no email address of anyone.
    const read = await call(lab.tester, 'get', url(res.body.id));
    expect(read.body.may).toEqual({ manage: false, addFinding: false, report: false });
    expect(JSON.stringify(read.body)).not.toContain('@');
  });

  it('starts only with a scope, someone who authorized it, and a system', async () => {
    const { body } = await create();
    const refused = await move(body.id, 'active', 1);
    expect(refusal(refused)).toEqual([409, 'ASSESSMENT_NOT_READY']);
    for (const [index, field] of (['scope', 'authorizedBy', 'systemIds'] as const).entries()) {
      expect((await move(body.id, 'active', index + 1)).status, field).toBe(409);
      const saved = await call(lab.auditor, 'patch', url(body.id), {
        [field]: ready()[field],
        version: index + 1,
      });
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    }
    expect((await move(body.id, 'active', 4)).body.status).toBe('active');
    // And keeps them while it runs.
    for (const empty of [{ scope: '' }, { authorizedBy: ' ' }, { systemIds: [] }]) {
      const res = await call(lab.auditor, 'patch', url(body.id), { ...empty, version: 5 });
      expect(refusal(res)).toEqual([409, 'ASSESSMENT_NOT_READY']);
    }
  });

  it('goes one way, and stays as it is when completed', async () => {
    const { id } = (await create(ready())).body;
    expect(refusal(await move(id, 'completed', 1))).toEqual([409, 'WRONG_STATUS_STEP']);
    expect((await move(id, 'active', 1)).status).toBe(200);
    expect((await move(id, 'completed', 2)).status).toBe(200);
    for (const status of ['draft', 'active'])
      expect(refusal(await move(id, status, 3))).toEqual([409, 'WRONG_STATUS_STEP']);
    const edit = await call(lab.auditor, 'patch', url(id), { scope: 'Everything', version: 3 });
    expect(refusal(edit)).toEqual([409, 'ASSESSMENT_COMPLETED']);
    // People still come and go.
    const people = await call(lab.auditor, 'post', url(id, '/participants'), {
      add: [lab.tester.membershipId],
    });
    expect(people.body.participants).toHaveLength(2);
  });

  it('records the old and the new scope, because it says what may be tested', async () => {
    const { id } = (await create(ready())).body;
    await call(lab.auditor, 'patch', url(id), { scope: 'Production too.', version: 1 });
    expect((await eventsOf(h, lab.org, id)).at(-1)!.changes).toEqual({
      scope: { from: ready().scope, to: 'Production too.' },
    });
  });

  it('refuses dates in the wrong order, also when only one of them changes', async () => {
    expect((await create({ endsOn: day(-1) })).status).toBe(400);
    const { id } = (await create()).body;
    const res = await call(lab.auditor, 'patch', url(id), { startsOn: day(20), version: 1 });
    expect([res.status, Object.keys(res.body.error.fields)]).toEqual([400, ['endsOn']]);
  });

  it('keeps a system that has findings', async () => {
    await lab.createFinding();
    const other = (await create(ready())).body;
    const change = (id: string) =>
      call(lab.auditor, 'patch', url(id), { systemIds: [], version: 1 });
    expect(refusal(await change(lab.assessment.id))).toEqual([409, 'ASSESSMENT_NOT_READY']);
    expect((await change(other.id)).status).toBe(200);
    const { system } = await lab.createAssessment([]);
    const res = await call(lab.auditor, 'patch', url(lab.assessment.id), {
      systemIds: [system.id],
      version: 1,
    });
    expect(refusal(res)).toEqual([409, 'SYSTEM_HAS_FINDINGS']);
    expect(res.body.error.message).toContain(lab.system.name);
  });

  it('accepts only systems and people of this organization', async () => {
    const stranger = await createLab(h);
    for (const [field, id] of [
      ['systemIds', stranger.system.id],
      ['participantIds', stranger.tester.membershipId],
    ] as const) {
      const res = await create({ [field]: [id] });
      expect([res.status, Object.keys(res.body.error.fields)]).toEqual([400, [field]]);
    }
  });

  it('shows and hides everything in it as people join and leave', async () => {
    const finding = await lab.createFinding({ task: null });
    const status = async () => [
      (await call(lab.outsider, 'get', lab.assessment.url)).status,
      (await call(lab.outsider, 'get', finding.url)).status,
    ];
    const change = (body: object) =>
      call(lab.auditor, 'post', url(lab.assessment.id, '/participants'), body);
    const ids = [lab.outsider.membershipId];
    expect(await status()).toEqual([404, 404]);
    await change({ add: ids });
    expect(await status()).toEqual([200, 200]);
    await change({ remove: ids });
    expect(await status()).toEqual([404, 404]);
    expect(await eventsOf(h, lab.org, lab.assessment.id)).toMatchObject([
      { changes: { participants: replaced([], [lab.outsider]) } },
      { changes: { participants: replaced([lab.outsider], []) } },
    ]);
  });

  it('answers a manager who leaves it, once', async () => {
    const res = await call(lab.auditor, 'post', url(lab.assessment.id, '/participants'), {
      remove: [lab.auditor.membershipId],
    });
    expect(res.status).toBe(200);
    expect((await call(lab.auditor, 'get', lab.assessment.url)).status).toBe(404);
  });

  it('is listed in pages, newest first, for those who take part', async () => {
    for (const startsIn of [1, 2, 2, 3])
      await create({ name: `In ${startsIn}`, startsOn: day(startsIn) });
    const seen: string[] = [];
    let next: string | null = '';
    while (next !== null) {
      const { body } = await call(
        lab.auditor,
        'get',
        `${lab.base}/assessments?limit=2${next && `&cursor=${next}`}`,
      );
      seen.push(...body.assessments.map((one: { name: string }) => one.name));
      next = body.next;
    }
    expect(seen).toEqual(['In 3', 'In 2', 'In 2', 'In 1', 'Winter review']);
    const of = async (by: Person, query = '') =>
      (await call(by, 'get', `${lab.base}/assessments${query}`)).body.assessments.length;
    expect([await of(lab.admin), await of(lab.tester), await of(lab.manager)]).toEqual([5, 1, 0]);
    expect(await of(lab.admin, '?status=draft')).toBe(4);
  });
});

describe('the report', () => {
  const reportOf = async (by: Person): Promise<AssessmentReport> => {
    const res = await call(by, 'get', url(lab.assessment.id, '/report'));
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body;
  };

  it('has the numbers of the database, and every finding behind them', async () => {
    const other = await lab.createAssessment([lab.auditor]);
    await lab.createFinding({ assessmentId: other.id });
    for (const severity of ['critical', 'high', 'high', 'medium', 'low'] as const) {
      await lab.createFinding({ severity });
      await lab.close(await lab.createFinding({ severity }));
    }
    await lab.close(await lab.createFinding({ severity: 'low' }), { kind: 'false_alarm' });
    // Closed once, and back again: it counts as open.
    const back = await lab.createFinding({ severity: 'critical' });
    await lab.close(back);
    await lab.act(lab.auditor, back, 'reopen', { reason: 'The report leaks again.' });

    const count = async (where = 'true') =>
      Number(
        (
          await raw.query(
            `select count(*) as n from finding where assessment_id = $1 and (${where})`,
            [lab.assessment.id],
          )
        ).rows[0].n,
      );
    const of = async (severity: string) => ({
      total: await count(`severity = '${severity}'`),
      open: await count(`severity = '${severity}' and status <> 'closed'`),
    });
    const report = await reportOf(lab.auditor);
    expect(report.numbers).toEqual({
      total: await count(),
      open: await count(`status <> 'closed'`),
      fixed: await count('closing_retest_id is not null'),
      closedWithoutFix: await count('closing_closure_id is not null'),
      bySeverity: {
        critical: await of('critical'),
        high: await of('high'),
        medium: await of('medium'),
        low: await of('low'),
      },
    });
    expect(report.numbers).toMatchObject({ total: 12, open: 6, fixed: 5, closedWithoutFix: 1 });
    expect(report.findings).toHaveLength(12);
    expect(report.findings.filter((one) => one.status !== 'closed')).toHaveLength(6);
    expect(report.assessment.findings).toEqual({ open: 6, total: 12 });
    expect(report.generatedBy).toBe(lab.auditor.user.name);
    expect(report.findings.find((one) => one.number === back.number)?.retests).toHaveLength(1);
  });

  it('leaves out projects that its reader cannot see', async () => {
    await lab.createFinding();
    expect(JSON.stringify(await reportOf(lab.auditor))).not.toContain(lab.project.name);
    expect((await reportOf(lab.admin)).findings[0]!.task?.project.name).toBe(lab.project.name);
  });
});

describe('systems', () => {
  const systems = () => `${lab.base}/systems`;
  it('cannot have the same name twice in one environment', async () => {
    const add = (name: string, environment = 'production') =>
      call(lab.manager, 'post', systems(), { name, kind: 'api', environment });
    const first = await add('Payments API');
    expect(first.status).toBe(200);
    const again = await add('payments api');
    expect(refusal(again)).toEqual([409, 'NAME_TAKEN']);
    expect(again.body.error.fields.name).toContain('already a system');
    const staging = await add('Payments API', 'staging');
    expect(staging.status).toBe(200);
    const change = (body: object) =>
      call(lab.manager, 'patch', `${systems()}/${staging.body.id}`, { ...body, version: 1 });
    expect(refusal(await change({ environment: 'production' }))).toEqual([409, 'NAME_TAKEN']);
    expect((await change({ name: 'PAYMENTS API' })).status).toBe(200);
    const both = [() => add('Search'), () => add('Search')];
    const twins = await whileLocked(h, lab.org, 'organization', lab.org.id, both);
    expect(twins.map((res) => res.status).sort()).toEqual([200, 409]);
  });

  it('are saved, renamed and recorded', async () => {
    const res = await call(lab.manager, 'post', systems(), { name: 'Billing', kind: 'web' });
    expect(res.body).toEqual({
      id: expect.any(String),
      name: 'Billing',
      kind: 'web',
      environment: 'production',
      version: 1,
    });
    const renamed = await call(lab.manager, 'patch', `${systems()}/${res.body.id}`, {
      name: 'Invoices',
      version: 1,
    });
    expect(renamed.body.name).toBe('Invoices');
    const old = await call(lab.manager, 'patch', `${systems()}/${res.body.id}`, {
      name: 'Bills',
      version: 1,
    });
    expect(refusal(old)).toEqual([409, 'CHANGED_MEANWHILE']);
    expect((await eventsOf(h, lab.org, res.body.id)).map((event) => event.changes)).toEqual([
      {
        name: { from: null, to: 'Billing' },
        kind: { from: null, to: 'web' },
        environment: { from: null, to: 'production' },
      },
      { name: { from: 'Billing', to: 'Invoices' } },
    ]);
  });
});
