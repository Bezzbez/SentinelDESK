import type { Severity } from '@sentineldesk/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { type Person, setMember, withBrokenAudit } from '../organizations/testing';
import { eventsOf, refusal } from '../projects/testing';
import { createLab, day, evidenceUrl, type Lab } from '../findings/testing';

/** docs/product-spec.md, R1 to R11, asked of the API directly. */

const h = createHarness();
let lab: Lab;
beforeEach(async () => {
  lab = await createLab(h);
});
afterAll(() => h.close());

type Finding = Awaited<ReturnType<Lab['createFinding']>>;
const notes = 'Asked for the report as another customer: 404.';
const passed = { result: 'passed', notes, evidenceUrl };
const reason = 'Decided in the weekly review.';
const retest = (by: Person, finding: Finding, body: object = {}) =>
  lab.act(by, finding, 'retests', { ...passed, ...body });
/** The last step. The task was reviewed before. */
const finishTask = async (by: Person) => {
  const id = lab.task.id;
  const { version } = await lab.inOrg((t) =>
    t.task.update({ where: { id }, data: { status: 'in_review' } }),
  );
  return by.client.call('post', `${lab.base}/tasks/${id}/status`, { status: 'done', version });
};
const moveProject = async (status: string) => {
  const { version } = await lab.inOrg((t) =>
    t.project.findUniqueOrThrow({ where: { id: lab.project.id } }),
  );
  return lab.manager.client.call('post', `${lab.base}/projects/${lab.project.slug}/status`, {
    status,
    version,
  });
};
const eventsAbout = (id: string) => eventsOf(h, lab.org, id);
const actions = async (id: string) => (await eventsAbout(id)).map(({ action }) => action);

describe('R1: a finding and the task that fixes it', () => {
  it('is planned as a new task, once', async () => {
    const finding = await lab.createFinding({ task: null });
    // The manager of the project may not see the finding yet; the auditor sees no project.
    const { client } = lab.admin;
    const plan = {
      project: lab.project.slug,
      title: 'Scope the Reports API',
      ownerId: lab.member.membershipId,
      startsOn: day(0),
      endsOn: day(5),
      version: 1,
    };
    const [one, two] = await Promise.all([
      client.call('post', `${finding.url}/plan`, plan),
      client.call('post', `${finding.url}/plan`, plan),
    ]);
    expect([one.status, two.status].sort()).toEqual([200, 409]);
    const done = one.status === 200 ? one : two;
    expect(done.body).toMatchObject({
      planned: true,
      daysShort: null,
      task: { title: 'Scope the Reports API', status: 'todo', project: { slug: lab.project.slug } },
    });
    // The refused one left no task behind.
    expect(await lab.inOrg((t) => t.task.count())).toBe(2);
    expect(await actions(finding.id)).toEqual(['finding.planned']);
    expect(await actions(done.body.task.id)).toEqual(['task.created']);
    // Now the people of the project see it.
    expect((await lab.manager.client.call('get', finding.url)).status).toBe(200);
  });

  it('leaves no task behind when the finding cannot be saved', async () => {
    const finding = await lab.createFinding({ task: null });
    const res = await withBrokenAudit(`record_id = '${finding.id}'`, () =>
      lab.act(lab.admin, finding, 'plan', {
        project: lab.project.slug,
        title: 'Scope the Reports API',
        ownerId: lab.member.membershipId,
        startsOn: day(0),
        endsOn: day(5),
      }),
    );
    expect(res.status).toBe(500);
    expect(await lab.inOrg((t) => t.task.count())).toBe(1);
    expect((await lab.now(finding)).taskId).toBeNull();
  });

  it('links to a task of a project the person can see, that is not done', async () => {
    const finding = await lab.createFinding({ task: null });
    const hiddenProject = await h.createProject(lab.org, lab.otherManager);
    const hidden = await h.createTask(lab.org, hiddenProject, lab.otherManager);
    const link = (by: Person, taskId: string) => lab.act(by, finding, 'task', { taskId });
    const done = await h.createTask(lab.org, lab.project, lab.member, { status: 'done' });

    // The auditor sees the finding, but not the project.
    const [unknown, unseen] = [
      await link(lab.auditor, crypto.randomUUID()),
      await link(lab.auditor, hidden.id),
    ];
    expect(unknown.status).toBe(400);
    expect({ ...unseen.body.error, requestId: 0 }).toEqual({ ...unknown.body.error, requestId: 0 });
    expect(refusal(await link(lab.admin, done.id))).toEqual([409, 'TASK_DONE']);
    await lab.setProject('completed');
    expect(refusal(await link(lab.admin, lab.task.id))).toEqual([409, 'PROJECT_NOT_ACTIVE']);
    await lab.setProject('active');
    const res = await link(lab.admin, lab.task.id);
    expect(res.body.task.id).toBe(lab.task.id);
  });
});

describe('R2: a project waits for its findings', () => {
  it('is not completed while a critical one is open', async () => {
    const finding = await lab.createFinding({ severity: 'critical' });
    // Not of this project, so it changes nothing.
    await lab.createFinding({ severity: 'critical', task: null });
    const res = await moveProject('completed');
    expect(refusal(res)).toEqual([409, 'PROJECT_BLOCKED']);
    expect(res.body.error.message).toContain(`SD-${finding.number}`);
    await lab.close(finding);
    expect((await moveProject('completed')).status).toBe(200);
  });

  it('is not archived while any is open', async () => {
    const finding = await lab.createFinding({ severity: 'low' });
    expect((await moveProject('completed')).status).toBe(200);
    expect(refusal(await moveProject('archived'))).toEqual([409, 'PROJECT_HAS_OPEN_FINDINGS']);
    await lab.close(finding);
    expect((await moveProject('archived')).status).toBe(200);
  });

  it('cannot be outrun by a finding that is reopened', async () => {
    const finding = await lab.createFinding({ severity: 'critical' });
    await lab.close(finding);
    const [completed, reopened] = await lab.allAtOnce([
      () => moveProject('completed'),
      () => lab.act(lab.admin, finding, 'reopen', { reason }),
    ]);
    expect([completed!.status, reopened!.status].sort()).toEqual([200, 409]);
    const { status } = await lab.inOrg((t) =>
      t.project.findUniqueOrThrow({ where: { id: lab.project.id } }),
    );
    expect(status === 'completed').toBe((await lab.now(finding)).status === 'closed');
  });
});

it('R2: a finding cannot become critical inside a project that is completed', async () => {
  const finding = await lab.createFinding({ severity: 'high' });
  const status = `${lab.base}/projects/${lab.project.slug}/status`;
  const { client } = lab.manager;
  expect((await client.call('post', status, { status: 'completed', version: 1 })).status).toBe(200);
  const raised = await lab.act(lab.manager, finding, 'edit', { severity: 'critical' });
  expect(raised).toMatchObject({ status: 409, body: { error: { code: 'PROJECT_NOT_ACTIVE' } } });
  expect((await lab.act(lab.manager, finding, 'edit', { title: 'Clearer title' })).status).toBe(
    200,
  );
  await client.call('post', status, { status: 'active', version: 2 });
  expect((await lab.act(lab.manager, finding, 'edit', { severity: 'critical' })).status).toBe(200);
});

it('a finding stays in a project that has ended, until someone reopens that project', async () => {
  const finding = await lab.createFinding({ severity: 'high' });
  const project = `${lab.base}/projects/${lab.project.slug}/status`;
  await lab.manager.client.call('post', project, { status: 'completed', version: 1 });
  const taken = await lab.act(lab.manager, finding, 'task', { taskId: null, reason });
  expect(refusal(taken)).toEqual([409, 'PROJECT_NOT_ACTIVE']);
});

describe('R3: a task waits for its findings', () => {
  it('is not done while one is open', async () => {
    const [one, two] = [await lab.createFinding(), await lab.createFinding({ severity: 'low' })];
    await lab.close(one);
    for (const by of [lab.member, lab.manager, lab.admin]) {
      const res = await finishTask(by);
      expect(refusal(res), by.user.name).toEqual([409, 'TASK_HAS_OPEN_FINDINGS']);
      expect(res.body.error.message).toContain(`SD-${two.number}`);
      expect(res.body.error.message).not.toContain(`SD-${one.number}`);
    }
    await lab.close(two);
    expect((await finishTask(lab.manager)).status).toBe(200);
  });

  it('can be finished together with the last retest', async () => {
    const finding = await lab.createFinding({ severity: 'high', status: 'retest' });
    const res = await retest(lab.manager, finding, { finishTask: true });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject({ status: 'closed', task: { status: 'done' } });
    expect(await lab.taskNow()).toMatchObject({ status: 'done', doneAt: expect.any(Date) });
    expect(await eventsAbout(lab.task.id)).toMatchObject([
      {
        action: 'task.status_changed',
        reason: `SD-${finding.number} passed its retest.`,
        actorId: lab.manager.membershipId,
      },
    ]);
  });

  it('is not finished with a retest while another finding is open, and nothing is saved', async () => {
    const finding = await lab.createFinding({ status: 'retest' });
    await lab.createFinding();
    const res = await retest(lab.manager, finding, { finishTask: true });
    expect(refusal(res)).toEqual([409, 'TASK_HAS_OPEN_FINDINGS']);
    expect((await lab.now(finding)).status).toBe('retest');
    expect(await lab.inOrg((t) => t.retest.count())).toBe(0);
  });

  it('is finished only by someone who may change that task', async () => {
    const finding = await lab.createFinding({ status: 'retest' });
    // One is a member. The other is a manager who cannot see the project.
    for (const by of [lab.tester, lab.auditor])
      expect((await retest(by, finding, { finishTask: true })).status).toBe(403);
    expect((await lab.taskNow()).status).toBe('todo');
    expect((await retest(lab.tester, finding)).status).toBe(200);
  });

  it('goes back to work when its finding is reopened', async () => {
    const finding = await lab.createFinding({ severity: 'high' });
    await lab.close(finding);
    expect((await finishTask(lab.manager)).status).toBe(200);
    const res = await lab.act(lab.tester, finding, 'reopen', { reason: 'The report leaks again.' });
    expect(res.body).toMatchObject({ status: 'open', cycle: 2 });
    expect(await lab.taskNow()).toMatchObject({ status: 'in_progress', doneAt: null });
    expect((await eventsAbout(lab.task.id)).at(-1)).toMatchObject({
      action: 'task.status_changed',
      changes: { status: { from: 'done', to: 'in_progress' } },
      reason: `SD-${finding.number} was reopened.`,
    });
    expect((await eventsAbout(finding.id)).at(-1)).toMatchObject({
      action: 'finding.reopened',
      reason: 'The report leaks again.',
    });
  });

  it('stays closed when its project has ended, without naming the project', async () => {
    const finding = await lab.createFinding();
    await lab.close(finding);
    await lab.setProject('archived');
    const res = await lab.act(lab.tester, finding, 'reopen', { reason });
    expect(refusal(res)).toEqual([409, 'PROJECT_NOT_ACTIVE']);
    expect(res.body.error.message).not.toContain(lab.project.name);
    expect((await lab.now(finding)).status).toBe('closed');
  });

  it('cannot be outrun by a finding that arrives', async () => {
    const finding = await lab.createFinding({ task: null });
    const [done, linked] = await lab.allAtOnce([
      () => finishTask(lab.manager),
      () => lab.act(lab.admin, finding, 'task', { taskId: lab.task.id }),
    ]);
    expect([done!.status, linked!.status].sort()).toEqual([200, 409]);
    const { status } = await lab.taskNow();
    expect(status === 'done').toBe((await lab.now(finding)).taskId === null);
  });
});

describe('R4: closing needs a passed retest', () => {
  it('has no other way to say that it is fixed', async () => {
    const finding = await lab.createFinding({ status: 'in_progress' });
    for (const body of [{ status: 'closed' }, { status: 'open' }, { status: 'done' }])
      expect((await lab.act(lab.admin, finding, 'status', body)).status).toBe(400);
    for (const body of [{ status: 'closed' }, { closingRetestId: crypto.randomUUID() }])
      expect((await lab.act(lab.admin, finding, 'edit', body)).status).toBe(400);
    expect((await lab.act(lab.admin, finding, 'closure', { kind: 'fixed', reason })).status).toBe(
      400,
    );
    expect(refusal(await retest(lab.tester, finding))).toEqual([409, 'NOT_WAITING_FOR_RETEST']);
    expect((await lab.now(finding)).status).toBe('in_progress');
  });

  it('takes the tester from the session, and refuses a request that names one', async () => {
    const finding = await lab.createFinding({ status: 'retest' });
    for (const field of ['tester', 'testerId', 'testedBy'])
      expect(
        (await retest(lab.tester, finding, { [field]: lab.admin.membershipId })).status,
        field,
      ).toBe(400);
    const res = await retest(lab.tester, finding);
    expect(res.body).toMatchObject({
      status: 'closed',
      retests: [
        {
          tester: { id: lab.tester.membershipId, name: lab.tester.user.name },
          result: 'passed',
          notes,
          evidenceUrl,
          severity: 'medium',
          cycle: 1,
        },
      ],
    });
  });

  it('needs a description of what was tested', async () => {
    const finding = await lab.createFinding({ status: 'retest' });
    for (const text of ['', 'Works now.', ' '.repeat(40)]) {
      const res = await retest(lab.tester, finding, { notes: text });
      expect([res.status, Object.keys(res.body.error.fields)]).toEqual([400, ['notes']]);
    }
  });

  it('counts one of two retests at the same moment', async () => {
    const finding = await lab.createFinding({ status: 'retest' });
    const answers = await lab.allAtOnce([
      () => retest(lab.tester, finding),
      () => retest(lab.auditor, finding, { result: 'failed' }),
    ]);
    expect(answers.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(await lab.inOrg((t) => t.retest.count())).toBe(1);
  });

  it('is what the database itself asks for', async () => {
    const finding = await lab.createFinding({ status: 'retest' });
    const other = await lab.createFinding({ status: 'retest' });
    await lab.close(other);
    const { closingRetestId } = await lab.now(other);
    for (const data of [
      { status: 'closed' as const },
      { status: 'closed' as const, closingRetestId },
    ])
      await expect(
        lab.inOrg((t) => t.finding.update({ where: { id: finding.id }, data })),
      ).rejects.toThrow();
  });
});

describe('R5: nobody retests their own fix', () => {
  const refused = async (by: Person, finding: Finding, word: string) => {
    for (const result of ['passed', 'failed']) {
      const res = await retest(by, finding, { result });
      expect(refusal(res), word).toEqual([403, 'NOT_ALLOWED']);
      expect(res.body.error.message).toContain(word);
    }
    expect((await by.client.call('get', finding.url)).body.may.retest).toBe(false);
  };

  it('refuses the owner, the owner of the task and whoever sent it', async () => {
    const finding = await lab.createFinding({ owner: lab.auditor, status: 'in_progress' });
    await lab.inOrg((t) =>
      t.task.update({ where: { id: lab.task.id }, data: { ownerId: lab.manager.membershipId } }),
    );
    expect((await lab.act(lab.admin, finding, 'status', { status: 'retest' })).status).toBe(200);
    await refused(lab.auditor, finding, 'You owned this finding');
    await refused(lab.manager, finding, 'You owned the task');
    await refused(lab.admin, finding, 'You sent this fix');
    expect((await retest(lab.tester, finding)).status).toBe(200);
  });

  it('refuses them after someone else took over', async () => {
    const finding = await lab.createFinding({ owner: lab.auditor });
    const edit = (body: object) => lab.act(lab.admin, finding, 'edit', body);
    expect((await edit({ ownerId: lab.owner.membershipId })).status).toBe(200);
    // The task goes from the manager to the member.
    const task = lab.url;
    for (const [version, by] of [
      [1, lab.manager],
      [2, lab.member],
    ] as const)
      expect(
        (await lab.manager.client.call('patch', task, { version, ownerId: by.membershipId }))
          .status,
      ).toBe(200);
    await lab.act(lab.owner, finding, 'status', { status: 'in_progress' });
    await lab.act(lab.owner, finding, 'status', { status: 'retest' });

    await refused(lab.auditor, finding, 'You owned this finding');
    await refused(lab.manager, finding, 'You owned the task');
    expect((await retest(lab.admin, finding)).status).toBe(200);
  });

  it('refuses the owner of a task that fixed it before', async () => {
    const finding = await lab.createFinding({ task: null });
    const mine = await h.createTask(lab.org, lab.project, lab.manager);
    for (const [taskId, body] of [
      [mine.id, {}],
      [lab.task.id, { reason }],
    ] as const)
      expect((await lab.act(lab.admin, finding, 'task', { taskId, ...body })).status).toBe(200);
    await lab.act(lab.owner, finding, 'status', { status: 'in_progress' });
    await lab.act(lab.owner, finding, 'status', { status: 'retest' });
    await refused(lab.manager, finding, 'You owned the task');
  });

  const giveTask = async (id: string, to: Person) => {
    const { version } = await lab.inOrg((t) => t.task.findUniqueOrThrow({ where: { id } }));
    return lab.admin.client.call('patch', `${lab.base}/tasks/${id}`, {
      version,
      ownerId: to.membershipId,
    });
  };
  const sendToRetest = async (finding: Finding) => {
    for (const status of ['in_progress', 'retest'])
      expect((await lab.act(lab.owner, finding, 'status', { status })).status).toBe(200);
  };

  it('refuses everyone who gave the task away before the finding was linked to it', async () => {
    const finding = await lab.createFinding({ task: null });
    const task = await h.createTask(lab.org, lab.project, lab.auditor);
    for (const next of [lab.manager, lab.member])
      expect((await giveTask(task.id, next)).status).toBe(200);
    expect((await lab.act(lab.admin, finding, 'task', { taskId: task.id })).status).toBe(200);
    await sendToRetest(finding);
    await refused(lab.auditor, finding, 'You owned the task');
    await refused(lab.manager, finding, 'You owned the task');
    expect((await retest(lab.tester, finding)).status).toBe(200);

    // Somebody else has tested what they did, so they may test the next fix.
    await lab.act(lab.admin, finding, 'reopen', { reason });
    await sendToRetest(finding);
    expect((await retest(lab.auditor, finding)).status).toBe(200);
  });

  it('refuses them too when the finding moves to that task from another one', async () => {
    const finding = await lab.createFinding();
    const task = await h.createTask(lab.org, lab.project, lab.manager);
    await giveTask(task.id, lab.member);
    const moved = await lab.act(lab.admin, finding, 'task', { taskId: task.id, reason });
    expect(moved.status).toBe(200);
    await sendToRetest(finding);
    await refused(lab.manager, finding, 'You owned the task');
  });

  it('knows them when the task changes hands at the very moment of the link', async () => {
    for (const linkFirst of [true, false]) {
      const finding = await lab.createFinding({ task: null });
      const task = await h.createTask(lab.org, lab.project, lab.manager);
      const steps = [
        () => lab.act(lab.admin, finding, 'task', { taskId: task.id }),
        () => giveTask(task.id, lab.colleague),
      ];
      const answers = await lab.allAtOnce(linkFirst ? steps : steps.toReversed());
      expect(answers.map((res) => res.status)).toEqual([200, 200]);
      const involved = await lab.inOrg((t) =>
        t.findingInvolvement.findMany({ where: { findingId: finding.id, role: 'task_owner' } }),
      );
      expect(involved.map(({ membershipId }) => membershipId).sort()).toEqual(
        [lab.manager.membershipId, lab.colleague.membershipId].sort(),
      );
    }
  });

  it('refuses the sender after a failed retest too', async () => {
    const finding = await lab.createFinding({ status: 'in_progress' });
    await lab.act(lab.auditor, finding, 'status', { status: 'retest' });
    expect((await retest(lab.tester, finding, { result: 'failed' })).status).toBe(200);
    await lab.act(lab.owner, finding, 'status', { status: 'retest' });
    await refused(lab.auditor, finding, 'You sent this fix');
  });

  it('starts again when the finding is reopened', async () => {
    const finding = await lab.createFinding({ status: 'in_progress' });
    await lab.act(lab.auditor, finding, 'status', { status: 'retest' });
    await retest(lab.tester, finding);
    await lab.act(lab.admin, finding, 'reopen', { reason });
    const rows = await lab.inOrg((t) =>
      t.findingInvolvement.findMany({
        where: { findingId: finding.id, cycle: 2 },
        select: { membershipId: true, role: true },
        orderBy: { role: 'asc' },
      }),
    );
    expect(rows).toEqual([
      { membershipId: lab.owner.membershipId, role: 'owner' },
      { membershipId: lab.member.membershipId, role: 'task_owner' },
    ]);
    await lab.act(lab.owner, finding, 'status', { status: 'in_progress' });
    await lab.act(lab.owner, finding, 'status', { status: 'retest' });
    expect((await retest(lab.auditor, finding)).status).toBe(200);
  });

  it('does not start again after closing without a fix, because nobody tested anything', async () => {
    const finding = await lab.createFinding({ status: 'in_progress' });
    await lab.act(lab.manager, finding, 'status', { status: 'retest' });
    await refused(lab.manager, finding, 'You sent this fix');
    await lab.act(lab.manager, finding, 'closure', { kind: 'false_alarm', reason });
    expect((await lab.act(lab.manager, finding, 'reopen', { reason })).status).toBe(200);
    await lab.act(lab.owner, finding, 'status', { status: 'in_progress' });
    await lab.act(lab.owner, finding, 'status', { status: 'retest' });
    await refused(lab.manager, finding, 'You sent this fix');
    expect((await retest(lab.auditor, finding)).status).toBe(200);
  });

  it('knows a new task owner at the very moment of the retest', async () => {
    const finding = await lab.createFinding({ status: 'retest' });
    const [given, tested] = await lab.allAtOnce([
      () =>
        lab.admin.client.call('patch', lab.url, { version: 1, ownerId: lab.manager.membershipId }),
      () => retest(lab.manager, finding),
    ]);
    expect(given!.status).toBe(200);
    const { status } = await lab.now(finding);
    // Either the retest came first, or it was refused. Never both owner and tester.
    expect([tested!.status, status]).toEqual(
      tested!.status === 200 ? [200, 'closed'] : [403, 'retest'],
    );
  });
});

describe('R6: critical and high need evidence', () => {
  it.each(['critical', 'high', 'medium', 'low'] as Severity[])('%s', async (severity) => {
    const finding = await lab.createFinding({ severity, status: 'retest' });
    const without = await retest(lab.tester, finding, { evidenceUrl: null });
    if (severity === 'critical' || severity === 'high') {
      expect(refusal(without)).toEqual([409, 'RETEST_NEEDS_EVIDENCE']);
      expect(Object.keys(without.body.error.fields)).toEqual(['evidenceUrl']);
      expect(await lab.inOrg((t) => t.retest.count())).toBe(0);
      expect((await retest(lab.tester, finding)).status).toBe(200);
    } else expect(without.status).toBe(200);
  });

  it('accepts only https links, without a password', async () => {
    const finding = await lab.createFinding({ severity: 'critical', status: 'retest' });
    for (const url of [
      '',
      'done',
      'http://evidence.example/7',
      'javascript:alert(1)//https://evidence.example',
      'https://',
      'https:evidence.example',
      'https:\\\\evidence.example',
      'https://ada:secret@evidence.example/7',
      'https://evidence.example/a b',
      `https://evidence.example/${'a'.repeat(2_000)}`,
      // Longer than that once a browser has spelled it out.
      `https://evidence.example/${'\u6f0f'.repeat(1_000)}`,
    ])
      expect((await retest(lab.tester, finding, { evidenceUrl: url })).status, url).toBe(400);
    const res = await retest(lab.tester, finding, { evidenceUrl: ' HTTPS://Evidence.example/7 ' });
    expect(res.body.retests[0].evidenceUrl).toBe('https://evidence.example/7');
  });

  it('does not need it to fail', async () => {
    const finding = await lab.createFinding({ severity: 'critical', status: 'retest' });
    const res = await retest(lab.tester, finding, { result: 'failed', evidenceUrl: null });
    expect(res.status).toBe(200);
  });
});

describe('R11: a second person confirms that a critical finding is fixed', () => {
  const critical = () => lab.createFinding({ severity: 'critical', status: 'retest' });
  const confirm = (by: Person, finding: Finding, body: object = {}) =>
    lab.act(by, finding, 'confirmation', { confirmed: true, ...body });
  const missing = 'The export still shows the report.';

  it('waits after the retest, and closes when it is confirmed', async () => {
    const finding = await critical();
    const tested = await retest(lab.tester, finding);
    expect(tested.body).toMatchObject({
      status: 'retest',
      awaitsConfirmation: true,
      may: { retest: false, confirm: false },
      retests: [{ result: 'passed', confirmation: null }],
    });
    // Until then it is open for everything else.
    expect(refusal(await moveProject('completed'))).toEqual([409, 'PROJECT_BLOCKED']);
    expect(refusal(await finishTask(lab.manager))).toEqual([409, 'TASK_HAS_OPEN_FINDINGS']);
    expect(refusal(await retest(lab.auditor, finding))).toEqual([409, 'WAITS_FOR_CONFIRMATION']);

    const { may } = (await lab.manager.client.call('get', finding.url)).body;
    expect(may).toMatchObject({ confirm: true, retest: false, finishTask: true });
    const res = await confirm(lab.manager, finding, { notes: 'Read the log.', finishTask: true });
    expect(res.body).toMatchObject({
      status: 'closed',
      awaitsConfirmation: false,
      may: { confirm: false },
      retests: [{ confirmation: { by: { name: lab.manager.user.name }, confirmed: true } }],
      task: { status: 'done' },
    });
    expect(await eventsAbout(finding.id)).toMatchObject([
      { action: 'finding.retest_to_confirm', actorId: lab.tester.membershipId },
      {
        action: 'finding.fix_confirmed',
        actorId: lab.manager.membershipId,
        changes: { status: { from: 'retest', to: 'closed' } },
        reason: 'Read the log.',
      },
    ]);
  });

  it('is nobody who fixed or tested it, and nobody without the role', async () => {
    const finding = await lab.createFinding({
      severity: 'critical',
      status: 'retest',
      owner: lab.auditor,
    });
    // Tested an earlier attempt, so they had a part in the test.
    await retest(lab.manager, finding, { result: 'failed' });
    await lab.act(lab.auditor, finding, 'status', { status: 'retest' });
    await retest(lab.tester, finding);
    for (const [by, word] of [
      [lab.auditor, 'You owned this finding'],
      [lab.manager, 'You retested this fix'],
      [lab.tester, 'Only an admin or a manager'],
      [lab.member, 'Only an admin or a manager'],
    ] as const)
      for (const body of [{}, { confirmed: false, notes: missing }]) {
        const res = await confirm(by, finding, body);
        expect(refusal(res), word).toEqual([403, 'NOT_ALLOWED']);
        expect(res.body.error.message).toContain(word);
        expect((await by.client.call('get', finding.url)).body.may.confirm).toBe(false);
      }
    expect((await lab.now(finding)).status).toBe('retest');
    expect((await confirm(lab.admin, finding)).body.status).toBe('closed');
  });

  it('can send it back, with a reason, and then all of it starts again', async () => {
    const finding = await critical();
    await retest(lab.tester, finding);
    expect((await confirm(lab.manager, finding, { confirmed: false })).status).toBe(400);
    const back = await confirm(lab.manager, finding, { confirmed: false, notes: missing });
    expect(back.body).toMatchObject({
      status: 'in_progress',
      awaitsConfirmation: false,
      retests: [{ result: 'passed', confirmation: { confirmed: false, notes: missing } }],
    });
    await lab.act(lab.owner, finding, 'status', { status: 'retest' });
    // The passed retest of before is no longer enough.
    expect(refusal(await confirm(lab.manager, finding))).toEqual([
      409,
      'NOT_WAITING_FOR_CONFIRMATION',
    ]);
    await retest(lab.tester, finding);
    expect((await confirm(lab.manager, finding)).body.status).toBe('closed');
  });

  it('leaves the task to the second person', async () => {
    const finding = await critical();
    const early = await retest(lab.admin, finding, { finishTask: true });
    expect(refusal(early)).toEqual([409, 'WAITS_FOR_CONFIRMATION']);
    expect(await lab.inOrg((t) => t.retest.count())).toBe(0);
    await retest(lab.tester, finding);
    // A manager who cannot see the project.
    expect((await confirm(lab.auditor, finding, { finishTask: true })).status).toBe(403);
    expect((await confirm(lab.auditor, finding)).body.status).toBe('closed');
    expect((await lab.taskNow()).status).toBe('todo');
  });

  it('stays needed when the severity is lowered while it waits', async () => {
    const finding = await critical();
    await retest(lab.tester, finding);
    const lowered = await lab.act(lab.admin, finding, 'edit', { severity: 'low', reason });
    expect(lowered.body).toMatchObject({ severity: 'low', awaitsConfirmation: true });
    expect(refusal(await retest(lab.auditor, finding))).toEqual([409, 'WAITS_FOR_CONFIRMATION']);
    expect((await confirm(lab.manager, finding)).body.status).toBe('closed');
  });

  it('stays needed when the severity was lowered before the retest, until it is opened again', async () => {
    const finding = await critical();
    expect(
      (await lab.act(lab.admin, finding, 'edit', { severity: 'low', reason })).body,
    ).toMatchObject({ severity: 'low', needsSecondPerson: true });
    const early = await retest(lab.admin, finding, { finishTask: true });
    expect(refusal(early)).toEqual([409, 'WAITS_FOR_CONFIRMATION']);
    const tested = await retest(lab.tester, finding);
    expect(tested.body).toMatchObject({ status: 'retest', awaitsConfirmation: true });
    // The database asks for it too, and nobody can take the mark away.
    const { confirmingRetestId, id } = await lab.now(finding);
    const close = { status: 'closed', closingRetestId: confirmingRetestId } as const;
    const past = { ...close, confirmingRetestId: null, needsSecondPerson: false };
    await expect(
      lab.inOrg((t) => t.finding.update({ where: { id }, data: past })),
    ).rejects.toThrow();
    expect((await confirm(lab.manager, finding)).body.status).toBe('closed');

    const again = await lab.act(lab.manager, finding, 'reopen', { reason });
    expect(again.body).toMatchObject({ severity: 'low', needsSecondPerson: false });
  });

  it('is not asked for other severities, and not after closing without a fix', async () => {
    const high = await lab.createFinding({ severity: 'high', status: 'retest' });
    expect((await retest(lab.tester, high)).body.status).toBe('closed');
    const finding = await critical();
    await retest(lab.tester, finding);
    const closed = await lab.act(lab.admin, finding, 'closure', { kind: 'false_alarm', reason });
    expect(closed.body).toMatchObject({ status: 'closed', awaitsConfirmation: false });
    expect(refusal(await confirm(lab.manager, finding))).toEqual([
      409,
      'NOT_WAITING_FOR_CONFIRMATION',
    ]);
  });

  it('counts one of two decisions at the same moment', async () => {
    const finding = await critical();
    await retest(lab.tester, finding);
    const answers = await lab.allAtOnce([
      () => confirm(lab.manager, finding),
      () => confirm(lab.auditor, finding, { confirmed: false, notes: missing }),
    ]);
    expect(answers.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(await lab.inOrg((t) => t.retestConfirmation.count())).toBe(1);
  });

  it('is saved together with its audit event, or not at all', async () => {
    const finding = await critical();
    await retest(lab.tester, finding);
    const res = await withBrokenAudit(`record_id = '${finding.id}'`, () =>
      confirm(lab.manager, finding),
    );
    expect(res.status).toBe(500);
    expect(await lab.now(finding)).toMatchObject({ status: 'retest', closingRetestId: null });
    expect(await lab.inOrg((t) => t.retestConfirmation.count())).toBe(0);
  });

  it('is what the database itself asks for', async () => {
    const finding = await critical();
    await retest(lab.tester, finding);
    const { confirmingRetestId: retestId, organizationId } = await lab.now(finding);
    const close = {
      status: 'closed' as const,
      closingRetestId: retestId,
      confirmingRetestId: null,
    };
    await expect(
      lab.inOrg((t) => t.finding.update({ where: { id: finding.id }, data: close })),
    ).rejects.toThrow();
    for (const by of [lab.tester, lab.owner, lab.member])
      await expect(
        lab.inOrg((t) =>
          t.retestConfirmation.create({
            data: {
              organizationId,
              findingId: finding.id,
              retestId: retestId!,
              confirmerId: by.membershipId,
              confirmed: true,
            },
          }),
        ),
      ).rejects.toThrow();
    // A decision stays as it was made.
    await confirm(lab.manager, finding, { confirmed: false, notes: missing });
    await expect(
      lab.inOrg((t) => t.retestConfirmation.updateMany({ data: { confirmed: true } })),
    ).rejects.toThrow();
  });
});

it('R7: a failed retest brings the work back and is kept', async () => {
  const finding = await lab.createFinding({ status: 'retest' });
  expect((await retest(lab.tester, finding, { result: 'failed' })).body.status).toBe('in_progress');
  await lab.act(lab.owner, finding, 'status', { status: 'retest' });
  const res = await retest(lab.auditor, finding);
  expect(res.body.status).toBe('closed');
  expect(res.body.retests.map((one: { result: string }) => one.result)).toEqual([
    'passed',
    'failed',
  ]);
  expect(await actions(finding.id)).toEqual([
    'finding.retest_failed',
    'finding.status_changed',
    'finding.retest_passed',
  ]);
});

describe('R8: date conflicts', () => {
  const conflictsOf = async (by: Person) => {
    const found = await by.client.call('get', `${lab.base}/findings?conflict=true`);
    return found.body.findings.map((one: { daysShort: number }) => one.daysShort);
  };
  it('appear when the task ends after the finding is due, and clear either way', async () => {
    // The task of the scene ends in 7 days.
    const finding = await lab.createFinding({ dueIn: 4 });
    await lab.createFinding({ dueIn: 7 });
    expect(await conflictsOf(lab.manager)).toEqual([3]);
    expect((await lab.manager.client.call('get', lab.url)).body.findings).toEqual({
      open: 2,
      worst: 'medium',
      conflictOn: day(4),
    });
    const project = `${lab.base}/projects/${lab.project.slug}`;
    expect((await lab.manager.client.call('get', project)).body).toMatchObject({
      health: 'at_risk',
      findings: { open: 2, critical: 0, conflicts: 1 },
    });
    // Without seeing the project, the auditor learns nothing about its dates.
    expect(await conflictsOf(lab.auditor)).toEqual([]);

    const earlier = await lab.manager.client.call('patch', lab.url, { version: 1, endsOn: day(4) });
    expect(earlier.body.findings.conflictOn).toBeNull();
    expect(await conflictsOf(lab.manager)).toEqual([]);
    const later = await lab.manager.client.call('patch', lab.url, { version: 2, endsOn: day(9) });
    expect(later.body.findings.conflictOn).toBe(day(4));
    expect(await conflictsOf(lab.manager)).toEqual([5, 2]);
    await lab.act(lab.manager, finding, 'edit', { dueOn: day(9), reason });
    expect(await conflictsOf(lab.manager)).toEqual([2]);
  });

  it('are gone when the finding is closed or the project has ended', async () => {
    const finding = await lab.createFinding({ dueIn: 4 });
    await lab.setProject('completed');
    expect(await conflictsOf(lab.manager)).toEqual([]);
    await lab.setProject('active');
    await lab.close(finding);
    expect(await conflictsOf(lab.manager)).toEqual([]);
  });
});

it('R8: a project that has ended has no conflicts, on any page', async () => {
  await lab.createFinding({ dueIn: 4 });
  const { client } = lab.manager;
  const project = `${lab.base}/projects/${lab.project.slug}`;
  await client.call('post', `${project}/status`, { status: 'completed', version: 1 });
  expect((await client.call('get', lab.url)).body.findings).toMatchObject({
    open: 1,
    conflictOn: null,
  });
  expect((await client.call('get', project)).body.findings).toMatchObject({
    open: 1,
    conflicts: 0,
  });
});

describe('R10: no quiet shortcuts', () => {
  it('needs a reason to lower the severity or to extend the due date', async () => {
    const finding = await lab.createFinding({ severity: 'high' });
    const edit = (body: object) => lab.act(lab.manager, finding, 'edit', body);
    for (const body of [{ severity: 'medium' }, { dueOn: day(31) }]) {
      for (const why of [{}, { reason: '' }, { reason: 'why not' }]) {
        const res = await edit({ ...body, ...why });
        expect([res.status, Object.keys(res.body.error.fields)]).toEqual([400, ['reason']]);
      }
      expect((await edit({ ...body, reason })).status).toBe(200);
    }
    // Stricter is always allowed.
    expect((await edit({ severity: 'critical', dueOn: day(3) })).status).toBe(200);
    const events = await eventsAbout(finding.id);
    expect(events.map((event) => event.reason)).toEqual([reason, reason, null]);
    expect(events[0]!.changes).toEqual({ severity: { from: 'high', to: 'medium' } });
  });

  it('never lets its owner do that, also after giving it away', async () => {
    const finding = await lab.createFinding({ severity: 'high', owner: lab.manager });
    const lower = { severity: 'low', reason };
    const extend = { dueOn: day(60), reason };
    const by = (body: object) => lab.act(lab.manager, finding, 'edit', body);
    expect((await by(lower)).status).toBe(403);
    expect((await by(extend)).status).toBe(403);
    // In one step with the change of owner, and after it.
    expect((await by({ ...lower, ownerId: lab.owner.membershipId })).status).toBe(403);
    expect((await by({ ownerId: lab.owner.membershipId })).status).toBe(200);
    expect((await by(lower)).status).toBe(403);
    expect((await lab.act(lab.admin, finding, 'edit', lower)).status).toBe(200);
  });

  it('lets only an admin lower a critical finding', async () => {
    const finding = await lab.createFinding({ severity: 'critical' });
    const lower = { severity: 'high', reason };
    const res = await lab.act(lab.manager, finding, 'edit', lower);
    expect(refusal(res)).toEqual([403, 'NOT_ALLOWED']);
    // The due date stays the manager's to move, with a reason.
    const later = await lab.act(lab.manager, finding, 'edit', { dueOn: day(60), reason });
    expect(later.body).toMatchObject({ severity: 'critical', may: { relax: true, lower: false } });
    expect((await lab.act(lab.admin, finding, 'edit', lower)).body.severity).toBe('high');
    // From there it is a manager's decision again.
    expect((await lab.act(lab.manager, finding, 'edit', { severity: 'low', reason })).status).toBe(
      200,
    );
  });

  it('needs a reason to move a finding, and keeps a critical one planned', async () => {
    const finding = await lab.createFinding({ severity: 'critical' });
    const other = await h.createTask(lab.org, lab.project, lab.member);
    const link = (taskId: string | null, more: object = {}, by = lab.manager) =>
      lab.act(by, finding, 'task', { taskId, ...more });
    expect(refusal(await link(null, { reason }))).toEqual([409, 'CRITICAL_NEEDS_TASK']);
    expect((await link(other.id)).status).toBe(400);
    expect((await link(other.id, { reason })).body.task.id).toBe(other.id);
    expect((await eventsAbout(finding.id)).at(-1)).toMatchObject({
      action: 'finding.moved',
      reason,
    });
    await lab.act(lab.admin, finding, 'edit', { severity: 'high', reason });
    expect((await link(null)).status).toBe(400);
    expect((await link(null, { reason })).body).toMatchObject({ planned: false, task: null });
  });

  it('keeps a finding in a project that the person cannot see', async () => {
    const finding = await lab.createFinding();
    const other = await h.createProject(lab.org, lab.auditor);
    const task = await h.createTask(lab.org, other, lab.auditor);
    for (const taskId of [task.id, null]) {
      const res = await lab.act(lab.auditor, finding, 'task', { taskId, reason });
      expect(res.status).toBe(403);
    }
    expect((await lab.auditor.client.call('get', finding.url)).body).toMatchObject({
      planned: true,
      task: null,
      may: { plan: false },
    });
  });
});

describe('closing without a fix (D37)', () => {
  const close = (by: Person, finding: Finding, body: object) =>
    lab.act(by, finding, 'closure', { reason, ...body });

  it('needs a manager with a reason, and for a critical one an admin', async () => {
    for (const [severity, statuses] of [
      ['high', [403, 200]],
      ['critical', [403, 403, 200]],
    ] as const)
      for (const [index, by] of [lab.tester, lab.manager, lab.admin].entries()) {
        if (index >= statuses.length) continue;
        const finding = await lab.createFinding({ severity });
        const { may } = (await by.client.call('get', finding.url)).body;
        const res = await close(by, finding, { kind: 'false_alarm' });
        expect(res.status, `${severity} ${index}`).toBe(statuses[index]);
        expect(may.closeWithoutFix).toBe(res.status === 200);
      }
    const finding = await lab.createFinding();
    expect((await close(lab.manager, finding, { kind: 'false_alarm', reason: '' })).status).toBe(
      400,
    );
  });

  it('is not for anyone who owned it', async () => {
    const finding = await lab.createFinding({ owner: lab.manager });
    expect((await close(lab.manager, finding, { kind: 'false_alarm' })).status).toBe(403);
    await lab.act(lab.admin, finding, 'edit', { ownerId: lab.owner.membershipId });
    expect((await close(lab.manager, finding, { kind: 'false_alarm' })).status).toBe(403);
  });

  it('accepts a risk until a day that is still to come', async () => {
    const finding = await lab.createFinding();
    for (const reviewOn of [day(-1), day(0), day(400), '9999-12-31'])
      expect((await close(lab.manager, finding, { kind: 'accepted_risk', reviewOn })).status).toBe(
        400,
      );
    expect((await close(lab.manager, finding, { kind: 'accepted_risk' })).status).toBe(400);
    const res = await close(lab.manager, finding, { kind: 'accepted_risk', reviewOn: day(90) });
    expect(res.body).toMatchObject({
      status: 'closed',
      closures: [
        {
          kind: 'accepted_risk',
          reviewOn: day(90),
          reason,
          approver: { id: lab.manager.membershipId },
        },
      ],
    });
  });

  it('points a duplicate at another finding, never in a circle or at a hidden one', async () => {
    const [one, two, hidden] = [
      await lab.createFinding(),
      await lab.createFinding(),
      await lab.createFinding({ task: null }),
    ];
    const as = (finding: Finding, duplicateOf: number) =>
      close(lab.manager, finding, { kind: 'duplicate', duplicateOf });
    const [self, unseen, missing] = [
      await as(one, one.number),
      await as(one, hidden.number),
      // New ones have at least four digits.
      await as(one, 999),
    ];
    expect([self.status, unseen.status, missing.status]).toEqual([400, 400, 400]);
    expect(unseen.body.error.message).toBe(missing.body.error.message);
    expect((await as(one, two.number)).body.closures[0].duplicateOf).toBe(two.number);
    expect((await as(two, one.number)).status).toBe(400);
  });
});

it('two findings cannot close each other as duplicates at the same time', async () => {
  const closed = [];
  for (let round = 0; round < 5; round++) {
    // Without a task: a shared one would already make them wait for each other.
    const [one, other] = [
      await lab.createFinding({ task: null }),
      await lab.createFinding({ task: null }),
    ];
    const close = (which: typeof one, repeats: typeof one) =>
      lab.act(lab.auditor, which, 'closure', {
        kind: 'duplicate',
        duplicateOf: repeats.number,
        reason,
      });
    const both = await Promise.all([close(one, other), close(other, one)]);
    closed.push(both.map(({ status }) => status).sort());
  }
  expect(closed).toEqual(Array.from({ length: 5 }, () => [200, 400]));
});

describe('statuses', () => {
  it('go one step at a time', async () => {
    const finding = await lab.createFinding();
    const move = (status: string) => lab.act(lab.owner, finding, 'status', { status });
    expect(refusal(await move('retest'))).toEqual([409, 'WRONG_STATUS_STEP']);
    expect((await move('in_progress')).status).toBe(200);
    expect(refusal(await move('in_progress'))).toEqual([409, 'WRONG_STATUS_STEP']);
    expect((await move('retest')).status).toBe(200);
    expect(refusal(await move('in_progress'))).toEqual([409, 'WRONG_STATUS_STEP']);
    await lab.close(finding);
    expect(refusal(await move('in_progress'))).toEqual([409, 'WRONG_STATUS_STEP']);
  });

  it('refuse every change to a closed finding, except to reopen it', async () => {
    const finding = await lab.createFinding();
    await lab.close(finding);
    for (const [action, body] of [
      ['edit', { title: 'Another title' }],
      ['task', { taskId: null, reason }],
      ['closure', { kind: 'false_alarm', reason }],
    ] as const)
      expect(refusal(await lab.act(lab.manager, finding, action, body)), action).toEqual([
        409,
        'FINDING_CLOSED',
      ]);
    expect((await lab.act(lab.manager, finding, 'reopen')).status).toBe(400);
    expect((await lab.act(lab.manager, finding, 'reopen', { reason })).status).toBe(200);
    expect(refusal(await lab.act(lab.manager, finding, 'reopen', { reason }))).toEqual([
      409,
      'FINDING_OPEN',
    ]);
  });

  it('answer 409 to an old version, for every change', async () => {
    const finding = await lab.createFinding();
    const old = { version: 9 };
    for (const [action, body] of [
      ['edit', { title: 'Another title' }],
      ['task', { taskId: null, reason }],
      ['status', { status: 'in_progress' }],
      ['closure', { kind: 'false_alarm', reason }],
      ['reopen', { reason }],
      ['retests', passed],
    ] as const)
      expect(
        refusal(await lab.act(lab.admin, finding, action, { ...body, ...old })),
        action,
      ).toEqual([409, 'CHANGED_MEANWHILE']);
  });
});

it('asks for the role of this moment, not of when the request arrived', async () => {
  const finding = await lab.createFinding();
  const [res] = await lab.allAtOnce(
    [() => lab.act(lab.manager, finding, 'closure', { kind: 'false_alarm', reason })],
    async (t) => {
      await t.membership.update({
        where: { id: lab.manager.membershipId },
        data: { role: 'member' },
      });
    },
  );
  expect(res!.status).toBe(403);
  await setMember(h, lab.org, lab.manager, { role: 'manager' });
  expect((await lab.now(finding)).status).toBe('open');
});

it('saves nothing when the audit trail cannot be written', async () => {
  const finding = await lab.createFinding({ status: 'retest' });
  await withBrokenAudit(`record_id = '${finding.id}'`, async () => {
    expect((await retest(lab.tester, finding)).status).toBe(500);
    expect(
      (await lab.act(lab.admin, finding, 'closure', { kind: 'false_alarm', reason })).status,
    ).toBe(500);
  });
  expect(await lab.now(finding)).toMatchObject({ status: 'retest', version: 1 });
  expect(await lab.inOrg((t) => t.retest.count())).toBe(0);
  expect(await lab.inOrg((t) => t.closure.count())).toBe(0);
});
