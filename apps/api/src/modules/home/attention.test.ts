import type { Attention, Home } from '@sentineldesk/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import type { Person } from '../organizations/testing';
import { createLab, day, evidenceUrl, type Lab } from '../findings/testing';

const h = createHarness();
let lab: Lab;
beforeEach(async () => {
  lab = await createLab(h);
});
afterAll(() => h.close());

const home = async (by: Person) => {
  const res = await by.client.call('get', `${lab.base}/home`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as Home;
};
const short = (item: Attention) =>
  item.why === 'late'
    ? ['late', item.task.title, item.finding?.number ?? null]
    : [item.why, item.finding.number];
const attention = async (by: Person) => {
  const { items, total } = (await home(by)).attention;
  expect(items).toHaveLength(Math.min(total, 10));
  return items.map(short);
};
const lateTask = (title: string) =>
  h.createTask(lab.org, lab.project, lab.member, { endsIn: -2, title });

describe('the side column', () => {
  it('has the projects a person sees, those in trouble first', async () => {
    const extra = async (name: string) => {
      const project = await h.createProject(lab.org, lab.manager);
      await lab.inOrg((t) => t.project.update({ where: { id: project.id }, data: { name } }));
      return project;
    };
    const names = ['F fine', 'A risky', 'B blocked', 'C fine', 'D fine', 'E fine'];
    const made = new Map<string, Awaited<ReturnType<typeof extra>>>();
    for (const name of names) made.set(name, await extra(name));
    await h.createTask(lab.org, made.get('A risky')!, lab.manager, { endsIn: -2 });
    const task = await h.createTask(lab.org, made.get('B blocked')!, lab.manager);
    await lab.createFinding({ severity: 'critical', task });
    await lab.setProject('archived');
    const progress = (await home(lab.admin)).progress.map(({ name, health }) => [name, health]);
    expect(progress).toEqual([
      ['B blocked', 'blocked'],
      ['A risky', 'at_risk'],
      ['C fine', null],
      ['D fine', null],
      ['E fine', null],
    ]);
    expect((await home(lab.outsider)).progress).toEqual([]);
  });

  it('has the newest events that the audit trail shows this person', async () => {
    const finding = await lab.createFinding();
    for (const title of ['One', 'Two', 'Three', 'Four', 'Five'])
      await lab.act(lab.manager, finding, 'edit', { title });
    for (const by of [lab.admin, lab.manager, lab.tester, lab.outsider]) {
      const { events } = (await by.client.call('get', `${lab.base}/audit?limit=4`)).body;
      const { recent } = await home(by);
      expect(recent).toEqual(events);
      // Members read only what they did themselves.
      expect(recent).toHaveLength(by === lab.admin || by === lab.manager ? 4 : 0);
    }
  });
});

describe('needs attention', () => {
  it('names every thing once, the worst first', async () => {
    const [scoped, plain, waiting] = [
      await lateTask('Scope the Reports API'),
      await lateTask('Write the runbook'),
      await lateTask('Rotate the keys'),
    ];
    const critical = await lab.createFinding({ severity: 'critical', task: scoped });
    const unplanned = await lab.createFinding({ severity: 'high', task: null });
    const retest = await lab.createFinding({ status: 'retest' });
    // Told by the late task that waits for it.
    const covered = await lab.createFinding({ status: 'retest', task: waiting, severity: 'high' });
    const accepted = await lab.createFinding({ task: null });
    await lab.close(accepted, { kind: 'accepted_risk', reviewIn: 0 });
    // Not these: a medium one without a task, a risk to review later, and a fix in progress.
    await lab.createFinding({ task: null });
    await lab.close(await lab.createFinding({ task: null }), {
      kind: 'accepted_risk',
      reviewIn: 5,
    });
    await lab.createFinding({ severity: 'high', status: 'in_progress' });

    const late = [
      ['late', plain.title, null],
      ['late', waiting.title, covered.number],
    ];
    const forAdmin = await attention(lab.admin);
    expect(forAdmin[0]).toEqual(['critical', critical.number]);
    expect(forAdmin.slice(1, 3).sort()).toEqual(late.sort());
    expect(forAdmin.slice(3)).toEqual([
      ['unplanned', unplanned.number],
      ['retest', retest.number],
      ['review', accepted.number],
    ]);
    // The late task is in a project that the auditor cannot see, so the retest speaks for itself.
    expect(await attention(lab.auditor)).toEqual([
      ['critical', critical.number],
      ['unplanned', unplanned.number],
      ['retest', covered.number],
      ['retest', retest.number],
      ['review', accepted.number],
    ]);
    expect(await attention(lab.outsider)).toEqual([]);
  });

  it('moves on when a second person confirms the retest of the critical finding', async () => {
    const task = await lateTask('Scope the Reports API');
    const finding = await lab.createFinding({ severity: 'critical', status: 'retest', task });
    const before = await home(lab.manager);
    expect(before.attention.items.map(short)).toEqual([['critical', finding.number]]);
    expect(before).toMatchObject({
      findings: { critical: 1, high: 0, medium: 0, low: 0 },
      projects: { active: 1, blocked: 1, atRisk: 0 },
    });
    const projects = async (health: string) =>
      (await lab.manager.client.call('get', `${lab.base}/projects?health=${health}`)).body.projects
        .length;
    expect([await projects('blocked'), await projects('at_risk')]).toEqual([1, 0]);

    await lab.act(lab.tester, finding, 'retests', {
      result: 'passed',
      notes: 'Asked for the report as another customer: 404.',
      evidenceUrl,
    });
    expect((await home(lab.manager)).attention.items).toMatchObject([
      { why: 'critical', finding: { status: 'retest', awaitsConfirmation: true } },
    ]);
    const res = await lab.act(lab.manager, finding, 'confirmation', {
      confirmed: true,
      finishTask: true,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(await home(lab.manager)).toMatchObject({
      findings: { critical: 0 },
      projects: { active: 1, blocked: 0, atRisk: 0 },
      attention: { total: 0, items: [] },
    });
  });

  it('shows the task itself once the finding is closed, if nobody finished it', async () => {
    const task = await lateTask('Scope the Reports API');
    const finding = await lab.createFinding({ severity: 'critical', task });
    await lab.close(finding);
    expect(await attention(lab.manager)).toEqual([['late', task.title, null]]);
    expect((await home(lab.manager)).projects).toMatchObject({ blocked: 0, atRisk: 1 });
  });
});

it('shows the date conflicts of projects the person sees, and none that are solved', async () => {
  const numbers = [];
  for (const dueIn of [6, 2, 5]) numbers.push((await lab.createFinding({ dueIn })).number);
  await lab.createFinding({ dueIn: 7 });
  const { conflicts, projects } = await home(lab.manager);
  expect(conflicts.total).toBe(3);
  expect(conflicts.findings.map(({ number, daysShort }) => [number, daysShort])).toEqual([
    [numbers[1], 5],
    [numbers[2], 2],
    [numbers[0], 1],
  ]);
  expect(projects).toMatchObject({ atRisk: 1 });
  expect((await home(lab.auditor)).conflicts).toEqual({ total: 0, findings: [] });

  await lab.manager.client.call('patch', lab.url, { version: 1, endsOn: day(2) });
  expect((await home(lab.manager)).conflicts.total).toBe(0);
  expect((await home(lab.manager)).projects).toMatchObject({ atRisk: 0 });
});

it('shows managers the audit events of what they see, and admins everything', async () => {
  const finding = await lab.createFinding({ task: null });
  await lab.act(lab.admin, finding, 'status', { status: 'in_progress' });
  const trail = async (by: Person) => {
    const res = await by.client.call('get', `${lab.base}/audit`);
    return res.body.events.map((event: { action: string; record: { number: number } }) => [
      event.action,
      event.record.number,
    ]);
  };
  const event = ['finding.status_changed', finding.number];
  expect(await trail(lab.admin)).toEqual([event]);
  expect(await trail(lab.auditor)).toEqual([event]);
  expect(await trail(lab.manager)).toEqual([]);
});
