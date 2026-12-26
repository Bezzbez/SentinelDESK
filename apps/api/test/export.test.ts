import { type AuditEvent, mostFileRows, type Finding, type Task } from '@sentineldesk/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { fromDay } from '../src/core/dates';
import { createLab, day, evidenceUrl, type Lab } from '../src/modules/findings/testing';
import { type Person, setMember, withBrokenAudit } from '../src/modules/organizations/testing';
import { readCsv } from './csv';
import { createHarness } from './harness';

const h = createHarness();
let lab: Lab;
beforeEach(async () => {
  lab = await createLab(h);
});
afterAll(() => h.close());

type List = 'tasks' | 'findings' | 'audit';
type Query = Record<string, string>;
const ask = (by: Person, list: List, query: Query = {}, headers: Query = {}) =>
  by.client.call(
    'post',
    `${lab.base}/${list}/export?${new URLSearchParams(query)}`,
    undefined,
    headers,
  );
/** The rows of a file by the names of its columns. */
const file = async (by: Person, list: List, query?: Query) => {
  const res = await ask(by, list, query);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  const [names, ...rows] = readCsv(res.text);
  const made = rows.map((row) => Object.fromEntries(row.map((cell, i) => [names![i]!, cell])));
  return { res, names: names!, rows: made as Query[] };
};
const page = async <T>(by: Person, list: List, query: Query = {}) => {
  const url = `${lab.base}/${list}?${new URLSearchParams({ ...query, limit: '100' })}`;
  const res = await by.client.call('get', url);
  expect(res.status).toBe(200);
  return res.body[list === 'audit' ? 'events' : list] as T[];
};
const exportsOf = () =>
  lab.inOrg((t) =>
    t.auditEvent.findMany({
      where: { action: { endsWith: '_exported' } },
      orderBy: { at: 'asc' },
      select: { action: true, actorId: true, recordType: true, recordId: true, changes: true },
    }),
  );

describe('who may download what', () => {
  it('follows the pages for tasks and findings, and only admins get the audit trail', async () => {
    await lab.createFinding();
    const people = [lab.admin, lab.manager, lab.member, lab.outsider];
    for (const by of people) {
      const [tasks, findings] = [await file(by, 'tasks'), await file(by, 'findings')];
      expect(tasks.rows.map((row) => row.Task)).toEqual(
        (await page<Task>(by, 'tasks')).map(({ title }) => title),
      );
      expect(findings.rows.map((row) => row.Number)).toEqual(
        (await page<Finding>(by, 'findings')).map(({ number }) => `SD-${number}`),
      );
    }
    for (const by of people.slice(1)) {
      const res = await ask(by, 'audit');
      expect([res.status, res.body.error.code]).toEqual([403, 'NOT_ALLOWED']);
    }
    expect((await ask(lab.admin, 'audit')).status).toBe(200);
  });

  it('leaves out hidden projects, with any filter and order', async () => {
    const hidden = await h.createProject(lab.org, lab.otherManager, [lab.outsider]);
    const task = await h.createTask(lab.org, hidden, lab.outsider, { title: 'Hidden task' });
    const secret = await lab.createFinding({ title: 'Seen from the assessment', task });
    const elsewhere = await lab.createAssessment([lab.otherManager], 'active', 'Hidden review');
    await lab.createFinding({ title: 'Hidden finding', task, assessmentId: elsewhere.id });
    await lab.createFinding({ title: 'Seen from the project', assessmentId: elsewhere.id });

    const queries: Query[] = [
      {},
      { sort: 'owner' },
      { sort: '-title' },
      { search: 'Hidden' },
      { project: hidden.slug },
      { owner: lab.outsider.membershipId },
    ];
    for (const query of queries)
      for (const by of [lab.manager, lab.member, lab.tester])
        for (const list of ['tasks', 'findings'] as const) {
          const { res } = await file(by, list, query);
          expect(res.text, JSON.stringify([list, query])).not.toContain('Hidden');
          expect(res.text).not.toContain(hidden.name);
        }
    // The tester sees the finding, and that a project they cannot see fixes it.
    const { rows } = await file(lab.tester, 'findings');
    expect(rows).toEqual([
      expect.objectContaining({
        Number: `SD-${secret.number}`,
        'Fixed by': "In a project that you can't see",
        Project: '',
        'Task ends': '',
      }),
    ]);
    // The manager sees one through the project, and not the name of its assessment.
    expect(await file(lab.manager, 'findings')).toMatchObject({
      rows: [{ Finding: 'Seen from the project', Assessment: '' }],
    });
    expect((await file(lab.admin, 'findings')).res.text).toContain('Hidden finding');
  });

  it('ends with the access: 401 without a session, 404 once suspended', async () => {
    for (const list of ['tasks', 'findings', 'audit'] as const) {
      const visitor = { ...lab.admin, client: h.newClient() };
      expect((await ask(visitor, list)).status).toBe(401);
    }
    await setMember(h, lab.org, lab.manager, { status: 'suspended' });
    expect((await ask(lab.manager, 'tasks')).status).toBe(404);
  });
});

describe('a file', () => {
  it('has the rows of the page, in its order and with its filters', async () => {
    for (const [title, endsIn] of [
      ['Beta', 2],
      ['alpha', 5],
      ['Émile', 1],
      ['Beta', 1],
    ] as const)
      await h.createTask(lab.org, lab.project, lab.member, { title, endsIn });
    for (const query of [
      { sort: 'title' },
      { sort: '-owner', status: 'todo' },
      { search: 'beta', sort: '-endsOn' },
      { late: 'true' },
      { owner: 'me' },
    ] as Query[]) {
      const rows = await page<Task>(lab.member, 'tasks', query);
      const made = await file(lab.member, 'tasks', query);
      expect(made.rows.map((row) => [row.Task, row.Ends])).toEqual(
        rows.map(({ title, endsOn }) => [title, endsOn]),
      );
      expect(made.res.headers['x-row-count']).toBe(String(rows.length));
      expect(made.res.headers['x-rows-left-out']).toBeUndefined();
    }
  });

  it('comes as a download that nothing keeps', async () => {
    const { res } = await file(lab.member, 'tasks');
    expect(res.headers).toMatchObject({
      'content-type': 'text/csv; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-length': String(Buffer.byteLength(res.text)),
    });
    expect(res.headers['content-disposition']).toMatch(
      new RegExp(`^attachment; filename="tasks-${lab.org.slug}-\\d{4}-\\d\\d-\\d\\d\\.csv"$`),
    );
  });

  it('has every value of a task and a finding', async () => {
    const finding = await lab.createFinding({ severity: 'critical', dueIn: 2 });
    const [task] = (await file(lab.manager, 'tasks')).rows;
    expect(task).toEqual({
      Task: 'Sample task',
      Project: lab.project.name,
      Owner: lab.member.user.name,
      Status: 'To do',
      Priority: 'Normal',
      Starts: day(-7),
      Ends: day(7),
      Late: 'No',
      'Open findings': '1',
      'Most severe finding': 'Critical',
      'Finding due before the end': day(2),
    });
    expect((await file(lab.admin, 'findings')).rows).toEqual([
      {
        Number: `SD-${finding.number}`,
        Finding: 'Reports readable across organizations',
        Severity: 'Critical',
        Status: 'Open',
        Owner: lab.owner.user.name,
        Due: day(2),
        Overdue: 'No',
        System: lab.system.name,
        Assessment: 'Winter review',
        'Fixed by': 'Sample task',
        Project: lab.project.name,
        'Task ends': day(7),
        'Days short': '5',
      },
    ]);
  });

  it('runs nothing in a spreadsheet, and keeps every letter', async () => {
    const titles = ['=HYPERLINK("https://evil.example")', '+1', '-1', '@x', 'Åtgärda "北京", nu'];
    for (const title of titles) {
      await h.createTask(lab.org, lab.project, lab.member, { title });
      await lab.createFinding({ title });
    }
    const safe = [...titles.slice(0, 4).map((title) => `'${title}`), titles[4]!].sort();
    const tasks = (await file(lab.member, 'tasks')).rows.map((row) => row.Task!);
    expect(tasks.filter((title) => title !== 'Sample task').sort()).toEqual(safe);
    const { rows, res } = await file(lab.member, 'findings');
    expect(rows.map((row) => row.Finding!).sort()).toEqual(safe);
    expect(res.text.startsWith('\uFEFF')).toBe(true);
  });

  it('never has evidence or the notes of a retest', async () => {
    const finding = await lab.createFinding({ severity: 'critical', task: null });
    const [step, tested, asked] = [
      'A step for the logs',
      'Tried it as another customer',
      'Too few',
    ];
    const evidence = { label: 'Request log', url: evidenceUrl, note: 'In the safe.' };
    await lab.tester.client.call('post', `${finding.url}/evidence`, evidence);
    await lab.act(lab.admin, finding, 'edit', { description: step });
    for (const status of ['in_progress', 'retest'])
      await lab.act(lab.owner, finding, 'status', { status });
    const passed = { result: 'passed', notes: tested, evidenceUrl };
    expect((await lab.act(lab.tester, finding, 'retests', passed)).status).toBe(200);
    const back = { confirmed: false, notes: `${asked} requests were tried.` };
    expect((await lab.act(lab.admin, finding, 'confirmation', back)).status).toBe(200);

    const trail = await file(lab.admin, 'audit');
    for (const text of [trail.res.text, (await file(lab.admin, 'findings')).res.text]) {
      expect(text).toContain(`SD-${finding.number}`);
      for (const secret of [evidenceUrl, 'Request log', 'In the safe', tested, asked, step])
        expect(text, secret).not.toContain(secret);
    }
    const sentBack = trail.rows.find(({ Action }) => Action === 'finding.fix_sent_back');
    expect(sentBack!.Reason).toBe('(notes of a retest, left out)');
  });
});

describe('the audit trail as a file', () => {
  it('has the events of the page with its filters, and times in both time zones', async () => {
    await lab.inOrg((t) =>
      t.organization.update({
        where: { id: lab.org.id },
        data: { timeZone: 'Asia/Kolkata' },
      }),
    );
    const { version } = (await lab.manager.client.call('get', lab.url)).body;
    await lab.manager.client.call('patch', lab.url, { title: 'New title', version });
    await lab.act(lab.manager, await lab.createFinding({ dueIn: 3 }), 'edit', {
      dueOn: day(9),
      reason: 'Waits for\na supplier, "maybe"',
    });
    for (const query of [{}, { kind: 'finding' }, { actor: 'me' }, { to: day(-3) }] as Query[]) {
      const events = await page<AuditEvent>(lab.admin, 'audit', query);
      const { rows } = await file(lab.admin, 'audit', query);
      expect(rows.map((row) => row['Id of the event'])).toEqual(events.map(({ id }) => id));
    }
    const { rows, names } = await file(lab.admin, 'audit', { actor: lab.manager.membershipId });
    expect(names.slice(0, 2)).toEqual(['Time (Asia/Kolkata)', 'Time (UTC)']);
    expect(rows).toEqual([
      expect.objectContaining({
        Who: lab.manager.user.name,
        Action: 'finding.updated',
        'Kind of record': 'Finding',
        Changes: `dueOn from ${day(3)} to ${day(9)}`,
        Reason: 'Waits for\na supplier, "maybe"',
      }),
      expect.objectContaining({
        Action: 'task.updated',
        Record: 'New title',
        Project: lab.project.name,
        Changes: 'title from Sample task to New title',
      }),
    ]);
    const [{ 'Time (Asia/Kolkata)': there, 'Time (UTC)': utc }] = rows as [Query];
    expect(new Date(`${there!.replace(' ', 'T')}+05:30`).getTime()).toBe(
      Math.floor(new Date(utc!).getTime() / 1000) * 1000,
    );
  });

  it('refuses days in the wrong order and fields that the page does not have', async () => {
    for (const query of [{ from: day(1), to: day(0) }, { limit: '5' }, { cursor: 'x' }] as Query[])
      expect((await ask(lab.admin, 'audit', query)).status).toBe(400);
    expect((await ask(lab.admin, 'tasks', { sort: 'status' })).status).toBe(400);
  });
});

describe('what is written down', () => {
  it('is who took how many rows of which list, and with which filters', async () => {
    await lab.createFinding();
    await file(lab.member, 'findings');
    await file(lab.member, 'findings', { open: 'true', severity: 'medium', sort: 'dueOn' });
    await file(lab.member, 'tasks', { owner: lab.member.membershipId, status: 'in_progress' });
    await file(lab.admin, 'audit');
    const about = { recordType: 'organization', recordId: lab.org.id };
    expect(await exportsOf()).toEqual([
      {
        action: 'organization.findings_exported',
        actorId: lab.member.membershipId,
        changes: { rows: { from: null, to: '1' } },
        ...about,
      },
      {
        action: 'organization.findings_exported',
        actorId: lab.member.membershipId,
        changes: {
          rows: { from: null, to: '1' },
          filters: { from: null, to: 'severity medium, open' },
        },
        ...about,
      },
      {
        action: 'organization.tasks_exported',
        actorId: lab.member.membershipId,
        changes: {
          rows: { from: null, to: '0' },
          filters: { from: null, to: 'owner (one chosen), status in progress' },
        },
        ...about,
      },
      {
        action: 'organization.audit_exported',
        actorId: lab.admin.membershipId,
        // The ones above.
        changes: { rows: { from: null, to: '3' } },
        ...about,
      },
    ]);
  });

  it('comes before the file: without the event there is no file', async () => {
    await lab.createFinding({ title: 'Never leaves' });
    await withBrokenAudit(`action = 'organization.findings_exported'`, async () => {
      const res = await ask(lab.admin, 'findings');
      expect(res.status).toBe(500);
      expect(res.text).not.toContain('Never leaves');
    });
    expect(await exportsOf()).toEqual([]);
  });

  it('is made from one moment, in which nothing can be changed', async () => {
    const count = () => h.db.snapshotOf(lab.org.id, (t) => t.task.count());
    await h.db.snapshotOf(lab.org.id, async (t) => {
      expect(await t.task.count()).toBe(1);
      await h.createTask(lab.org, lab.project, lab.member);
      expect(await t.task.count()).toBe(1);
      expect(await count()).toBe(2);
    });
    await expect(
      h.db.snapshotOf(lab.org.id, (t) => t.task.updateMany({ data: { title: 'x' } })),
    ).rejects.toThrow(/read-only/);
  });

  it('does not wait for others, and others do not wait for a file', async () => {
    await lab.createFinding();
    // A snapshot could not add to a chain that moved meanwhile, so the event has its own step.
    const answers = await Promise.all([
      ask(lab.admin, 'audit'),
      ask(lab.member, 'findings'),
      ask(lab.owner, 'findings'),
      ...Array.from({ length: 5 }, () =>
        lab.member.client.call('post', `${lab.url}/comments`, { body: 'Meanwhile' }),
      ),
    ]);
    expect(answers.map(({ status }) => status)).toEqual(answers.map(() => 200));
  });
});

describe('limits', () => {
  it('end a file at the most rows, and say so', async () => {
    const day0 = fromDay(day(0));
    const batch = 1000;
    for (let from = 0; from < mostFileRows; from += batch)
      await lab.inOrg((t) =>
        t.task.createMany({
          data: Array.from({ length: batch }, (_, i) => ({
            organizationId: lab.org.id,
            projectId: lab.project.id,
            title: `Task ${i % 7}`,
            ownerId: lab.member.membershipId,
            startsOn: day0,
            endsOn: day0,
          })),
        }),
      );
    const started = performance.now();
    const { res, rows } = await file(lab.member, 'tasks', { sort: 'title' });
    const seconds = (performance.now() - started) / 1000;
    expect(rows).toHaveLength(mostFileRows);
    expect(res.headers['x-row-count']).toBe(String(mostFileRows));
    expect(res.headers['x-rows-left-out']).toBe('yes');
    expect(res.headers['content-disposition']).toContain(`-first-${mostFileRows}.csv"`);
    // The web app gives up after 30.
    expect(seconds).toBeLessThan(20);
    process.stdout.write(`${mostFileRows} tasks took ${seconds.toFixed(1)} s\n`);
    const all = await file(lab.member, 'tasks', { sort: 'title', search: 'Task 1' });
    expect(all.res.headers['x-rows-left-out']).toBeUndefined();
  }, 60_000);

  it('are one file at a time and twenty an hour for each person', async () => {
    const together = await Promise.all([1, 2, 3].map(() => ask(lab.member, 'tasks')));
    expect(together.map(({ status }) => status).sort()).toEqual([200, 429, 429]);
    const refused = together.find(({ status }) => status === 429)!;
    expect(refused.body.error.message).toMatch(/^Another file is still on its way/);

    for (let i = 1; i < 20; i++) expect((await ask(lab.member, 'tasks')).status).toBe(200);
    const last = await ask(lab.member, 'findings');
    expect([last.status, last.body.error.code]).toEqual([429, 'TOO_MANY']);
    // Others, and other requests, go on.
    expect((await ask(lab.manager, 'tasks')).status).toBe(200);
    expect(await page(lab.member, 'tasks')).toHaveLength(1);
  });
});
