import type { Finding, Severity } from '@sentineldesk/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { type Person, setMember } from '../organizations/testing';
import { eventsOf, refusal, replaced } from '../projects/testing';
import { createLab, day, evidenceUrl, type Lab } from './testing';

const h = createHarness();
let lab: Lab;
beforeEach(async () => {
  lab = await createLab(h);
});
afterAll(() => h.close());

const reason = 'Decided in the weekly review.';
const create = (by: Person, body: object = {}, url = lab.assessment.url) =>
  by.client.call('post', `${url}/findings`, {
    title: 'Tokens never expire',
    systemId: lab.system.id,
    severity: 'high',
    ownerId: lab.owner.membershipId,
    dueOn: day(9),
    ...body,
  });
const get = async (by: Person, url: string) => (await by.client.call('get', url)).body;
const list = async (by: Person, query = '') => {
  const res = await by.client.call('get', `${lab.base}/findings${query}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as { findings: Finding[]; next: string | null };
};
const numbersOf = async (by: Person, query = '') =>
  (await list(by, query)).findings.map(({ number }) => number);

describe('adding a finding', () => {
  it('saves everything, numbers it, records it and tells its owner', async () => {
    const res = await create(lab.tester, {
      description: 'A token of last year still works.',
      fix: 'Expire tokens after 30 days.',
      asvsRef: 'V9.2.1',
    });
    expect(res.body).toEqual({
      number: expect.any(Number),
      title: 'Tokens never expire',
      description: 'A token of last year still works.',
      fix: 'Expire tokens after 30 days.',
      asvsRef: 'V9.2.1',
      severity: 'high',
      status: 'open',
      owner: { id: lab.owner.membershipId, name: lab.owner.user.name, active: true },
      dueOn: day(9),
      overdue: false,
      system: { id: lab.system.id, name: lab.system.name, kind: 'api' },
      assessment: { id: lab.assessment.id, name: 'Winter review' },
      planned: false,
      task: null,
      daysShort: null,
      needsSecondPerson: false,
      awaitsConfirmation: false,
      cycle: 1,
      createdAt: expect.any(String),
      retests: [],
      closures: [],
      evidence: [],
      taskAlsoFixes: [],
      may: {
        edit: false,
        relax: false,
        lower: false,
        plan: false,
        advance: false,
        retest: false,
        confirm: false,
        finishTask: false,
        closeWithoutFix: false,
        reopen: false,
        addEvidence: true,
      },
      involvedAs: null,
      version: 1,
    });
    const { id } = await lab.inOrg((t) => t.finding.findFirstOrThrow());
    const [event] = await eventsOf(h, lab.org, id);
    expect(event).toMatchObject({ action: 'finding.created', actorId: lab.tester.membershipId });
    expect(event!.changes).toEqual({
      title: { from: null, to: 'Tokens never expire' },
      severity: { from: null, to: 'high' },
      system: {
        from: null,
        to: lab.system.name,
        fromIds: [],
        toIds: [lab.system.id],
      },
      owner: replaced([], [lab.owner]),
      dueOn: { from: null, to: day(9) },
    });
    const { notifications } = await get(lab.owner, `${lab.base}/notifications`);
    expect(notifications).toMatchObject([
      { kind: 'finding_assigned', task: null, finding: { number: res.body.number } },
    ]);
  });

  it('gives every finding a number that tells nothing about the others', async () => {
    const answers = await Promise.all(Array.from({ length: 8 }, () => create(lab.tester)));
    const numbers = answers.map((res) => res.body.number as number);
    expect(new Set(numbers).size).toBe(8);
    for (const number of numbers) expect(String(number)).toMatch(/^\d{4}$/);
    // Neither neighbours nor in the order in which they came. By chance, less than once in 10,000.
    const inOrder = numbers.toSorted((a, b) => a - b);
    expect(inOrder.at(-1)! - inOrder[0]!).toBeGreaterThan(100);
    expect(numbers).not.toEqual(inOrder);
  });

  it('accepts only a system in scope and an owner who is active here', async () => {
    const elsewhere = await lab.createAssessment([lab.tester]);
    const stranger = await h.createPerson(await h.createOrg(), 'member');
    await setMember(h, lab.org, lab.outsider, { status: 'suspended' });
    for (const [field, body] of [
      ['systemId', { systemId: elsewhere.system.id }],
      ['systemId', { systemId: crypto.randomUUID() }],
      ['ownerId', { ownerId: stranger.membershipId }],
      ['ownerId', { ownerId: lab.outsider.membershipId }],
    ] as const) {
      const res = await create(lab.tester, body);
      expect([res.status, Object.keys(res.body.error.fields)]).toEqual([400, [field]]);
    }
  });

  it.each(['draft', 'completed'] as const)('refuses in a %s assessment', async (status) => {
    const other = await lab.createAssessment([lab.tester], status);
    const res = await create(lab.tester, { systemId: other.system.id }, other.url);
    expect(refusal(res)).toEqual([409, 'ASSESSMENT_NOT_ACTIVE']);
  });

  it('refuses fields that only the server decides', async () => {
    for (const field of ['number', 'status', 'organizationId', 'assessmentId', 'cycle'])
      expect((await create(lab.tester, { [field]: 1 })).status, field).toBe(400);
  });
});

describe('editing', () => {
  it('saves and records only what changed, and says when a text changed but not what', async () => {
    const finding = await lab.createFinding();
    const res = await lab.act(lab.manager, finding, 'edit', {
      title: 'Reports leak',
      description: 'New words.',
      severity: 'medium',
      ownerId: lab.colleague.membershipId,
    });
    expect(res.body).toMatchObject({ title: 'Reports leak', version: 2 });
    const [event] = await eventsOf(h, lab.org, finding.id);
    expect(event!.changes).toEqual({
      title: { from: 'Reports readable across organizations', to: 'Reports leak' },
      description: { from: null, to: null },
      owner: replaced([lab.owner], [lab.colleague]),
    });
    // Nothing new, so nothing happens.
    const same = await lab.act(lab.manager, finding, 'edit', { title: 'Reports leak' });
    expect(same.body.version).toBe(2);
    expect(await eventsOf(h, lab.org, finding.id)).toHaveLength(1);
  });

  it('answers a manager who gives away a finding they only saw as its owner', async () => {
    const finding = await lab.createFinding({ owner: lab.otherManager });
    const res = await lab.act(lab.otherManager, finding, 'edit', {
      ownerId: lab.owner.membershipId,
    });
    expect([res.status, res.body.owner?.id]).toEqual([200, lab.owner.membershipId]);
    expect((await lab.otherManager.client.call('get', finding.url)).status).toBe(404);
  });

  it('answers a manager who takes a finding out of the project they saw it through', async () => {
    const finding = await lab.createFinding();
    const res = await lab.act(lab.manager, finding, 'task', { taskId: null, reason });
    expect([res.status, res.body.planned]).toEqual([200, false]);
    expect((await lab.manager.client.call('get', finding.url)).status).toBe(404);
  });
});

describe('what each reader sees', () => {
  it('hides the project from the assessment, and the assessment from the project', async () => {
    const finding = await lab.createFinding({ dueIn: 2 });
    const other = await lab.createFinding();
    const inProject = await get(lab.colleague, finding.url);
    expect(inProject).toMatchObject({
      assessment: null,
      task: { id: lab.task.id, project: { slug: lab.project.slug } },
      daysShort: 5,
      taskAlsoFixes: [other.number],
    });
    const inAssessment = await get(lab.auditor, finding.url);
    expect(inAssessment).toMatchObject({
      assessment: { id: lab.assessment.id },
      planned: true,
      task: null,
      daysShort: null,
      taskAlsoFixes: [],
    });
    for (const secret of [lab.project.name, lab.project.slug, lab.task.id])
      expect(JSON.stringify(inAssessment)).not.toContain(secret);
    expect(JSON.stringify(inProject)).not.toContain('Winter review');
  });

  it('hides evidence from other members, also in retests, history and audit trail', async () => {
    const secret = 'https://evidence.example/secret-7';
    const finding = await lab.createFinding({ status: 'retest' });
    const added = await lab.act(lab.tester, finding, 'evidence', {
      label: 'Secret label',
      url: secret,
      version: undefined,
    });
    expect(added.status, JSON.stringify(added.body)).toBe(200);
    await lab.act(lab.tester, finding, 'retests', {
      result: 'failed',
      notes: 'Still readable as another customer.',
      evidenceUrl: secret,
    });
    for (const who of ['admin', 'manager', 'auditor', 'tester', 'owner'] as const) {
      const body = await get(lab[who], finding.url);
      expect(body.evidence, who).toMatchObject([{ url: secret, label: 'Secret label' }]);
      expect(body.retests[0].evidenceUrl).toBe(secret);
    }
    for (const who of ['member', 'colleague'] as const) {
      const body = await get(lab[who], finding.url);
      expect(body.evidence, who).toBeNull();
      expect(body.retests).toMatchObject([{ evidenceUrl: null, result: 'failed' }]);
    }
    const trail = JSON.stringify([
      await get(lab.admin, `${lab.base}/audit`),
      await get(lab.colleague, `${finding.url}/history`),
    ]);
    expect(trail).toContain('finding.evidence_added');
    expect(trail + h.logs.join('')).not.toMatch(/secret-7|Secret label/);
  });

  it('hides the number of a finding that they cannot see behind a duplicate', async () => {
    const [finding, hidden] = [await lab.createFinding(), await lab.createFinding({ task: null })];
    await lab.close(finding, { kind: 'duplicate', duplicateOfId: hidden.id });
    const of = async (by: Person) => (await get(by, finding.url)).closures[0].duplicateOf;
    expect(await of(lab.auditor)).toBe(hidden.number);
    expect(await of(lab.colleague)).toBeNull();
  });

  it('hides the names of tasks they cannot see from the history', async () => {
    const finding = await lab.createFinding({ task: null });
    await lab.act(lab.admin, finding, 'task', { taskId: lab.task.id });
    const { events } = await get(lab.auditor, `${finding.url}/history`);
    expect(events).toMatchObject([{ action: 'finding.planned', changes: {} }]);
    const seen = await get(lab.colleague, `${finding.url}/history`);
    expect(seen.events[0].changes).toEqual({ task: { from: null, to: 'Sample task' } });
  });
});

describe('the list', () => {
  /** One of each severity in the project, and two outside it. */
  const fill = async () => {
    const make = (severity: Severity, more = {}) => lab.createFinding({ severity, ...more });
    const low = await make('low', { dueIn: -4 });
    const high = await make('high', { dueIn: 20 });
    const sooner = await make('high', { dueIn: 3, title: 'Tokens never expire' });
    const critical = await make('critical', { task: null, owner: lab.outsider });
    const closed = await make('critical', { task: null });
    await lab.close(closed);
    const all = { low, high, sooner, critical, closed };
    return Object.fromEntries(
      Object.entries(all).map(([name, { number }]) => [name, number]),
    ) as Record<keyof typeof all, number>;
  };

  it('puts the worst first, then the first to be due, for exactly those who may see it', async () => {
    const f = await fill();
    // Both critical ones are due on the same day, so their numbers decide.
    const both = [f.critical, f.closed].sort((a, b) => a - b);
    expect(await numbersOf(lab.admin)).toEqual([...both, f.sooner, f.high, f.low]);
    expect(await numbersOf(lab.auditor)).toEqual(await numbersOf(lab.admin));
    expect(await numbersOf(lab.manager)).toEqual([f.sooner, f.high, f.low]);
    expect(await numbersOf(lab.outsider)).toEqual([f.critical]);
    expect(await numbersOf(lab.otherManager)).toEqual([]);
  });

  it('counts the same ones for each severity', async () => {
    await fill();
    for (const who of ['admin', 'manager', 'outsider', 'otherManager'] as const) {
      const numbers = await get(lab[who], `${lab.base}/findings/numbers`);
      for (const severity of ['critical', 'high', 'medium', 'low'])
        expect(numbers[severity], `${who} ${severity}`).toEqual({
          open: (await numbersOf(lab[who], `?severity=${severity}&open=true`)).length,
          total: (await numbersOf(lab[who], `?severity=${severity}`)).length,
        });
    }
  });

  it('filters', async () => {
    const f = await fill();
    for (const [query, expected] of [
      ['open=true', [f.critical, f.sooner, f.high, f.low]],
      ['status=closed', [f.closed]],
      ['severity=high', [f.sooner, f.high]],
      ['unplanned=true', [f.critical]],
      ['conflict=true', [f.sooner, f.low]],
      [`project=${lab.project.slug}`, [f.sooner, f.high, f.low]],
      [`task=${lab.task.id}`, [f.sooner, f.high, f.low]],
      [`assessment=${lab.assessment.id}&open=true`, [f.critical, f.sooner, f.high, f.low]],
      [`system=${lab.system.id}&severity=low`, [f.low]],
      [`owner=${lab.outsider.membershipId}`, [f.critical]],
      ['owner=me', []],
      ['search=tokens', [f.sooner]],
      [`search=SD-${f.high}`, [f.high]],
      [`search=sd${f.high}`, [f.high]],
      ['search=%25', []],
      ['search=_', []],
    ] as const)
      expect(await numbersOf(lab.admin, `?${query}`), query).toEqual(expected);
  });

  it('answers nothing to a filter about something the person cannot see', async () => {
    await fill();
    for (const query of [`project=${lab.project.slug}`, `task=${lab.task.id}`])
      expect(await numbersOf(lab.auditor, `?${query}`), query).toEqual([]);
    expect(await numbersOf(lab.manager, `?assessment=${lab.assessment.id}`)).toEqual([]);
  });

  it('goes through every page once, and refuses the place of a hidden finding', async () => {
    const f = await fill();
    const seen: number[] = [];
    let next: string | null = '';
    while (next !== null) {
      const page = await list(lab.admin, `?limit=2${next && `&cursor=${next}`}`);
      seen.push(...page.findings.map(({ number }) => number));
      next = page.next;
    }
    expect(seen).toEqual(await numbersOf(lab.admin));
    const { next: cursor } = await list(lab.admin, '?limit=1');
    const hidden = await lab.manager.client.call('get', `${lab.base}/findings?cursor=${cursor}`);
    expect([hidden.status, f.critical]).toEqual([400, expect.any(Number)]);
    const broken = await lab.manager.client.call('get', `${lab.base}/findings?cursor=x`);
    expect(hidden.body.error.message).toBe(broken.body.error.message);
  });

  it('goes on after a page whose last finding was closed or changed meanwhile', async () => {
    const f = await fill();
    const first = await list(lab.admin, '?open=true&limit=2');
    expect(first.findings.at(-1)?.number).toBe(f.sooner);
    const rest = `?open=true&limit=9&cursor=${first.next}`;
    const before = (await list(lab.admin, rest)).findings.map(({ number }) => number);
    expect(before).toEqual([f.high, f.low]);
    const { id } = await lab.inOrg((t) =>
      t.finding.findFirstOrThrow({ where: { number: f.sooner } }),
    );
    await lab.close({ id });
    expect((await list(lab.admin, rest)).findings.map(({ number }) => number)).toEqual(before);
  });

  it('calls a finding overdue only while it is open', async () => {
    const f = await fill();
    const of = async (number: number) =>
      (await list(lab.admin)).findings.find((one) => one.number === number)!.overdue;
    expect([await of(f.low), await of(f.sooner)]).toEqual([true, false]);
    await lab.close(
      await lab.inOrg((t) => t.finding.findFirstOrThrow({ where: { number: f.low } })),
    );
    expect(await of(f.low)).toBe(false);
  });
});

describe('evidence', () => {
  it('needs a link or a note, and is removed by whoever added it', async () => {
    const finding = await lab.createFinding();
    const add = (by: Person, body: object) =>
      by.client.call('post', `${finding.url}/evidence`, { label: 'Request log', ...body });
    expect((await add(lab.tester, {})).status).toBe(400);
    expect((await add(lab.tester, { url: 'http://evidence.example' })).status).toBe(400);
    expect((await add(lab.tester, { url: 'javascript:alert(1)' })).status).toBe(400);
    const added = await add(lab.tester, { url: evidenceUrl });
    expect(added.body.evidence).toMatchObject([
      { url: evidenceUrl, addedBy: { id: lab.tester.membershipId }, removable: true },
    ]);
    const { id } = added.body.evidence[0];
    expect((await get(lab.owner, finding.url)).evidence[0].removable).toBe(false);
    const remove = (by: Person) => by.client.call('delete', `${finding.url}/evidence/${id}`);
    expect((await remove(lab.owner)).status).toBe(403);
    expect((await remove(lab.tester)).status).toBe(204);
    expect((await remove(lab.tester)).status).toBe(404);
    const other = await lab.createFinding();
    const elsewhere = await add(lab.tester, { note: 'In the safe.' });
    expect(
      (
        await lab.tester.client.call(
          'delete',
          `${other.url}/evidence/${elsewhere.body.evidence[0].id}`,
        )
      ).status,
    ).toBe(404);
  });
});

describe('what fits in one report', () => {
  it('is limited for the evidence of a whole assessment', async () => {
    const [finding, full] = [await lab.createFinding(), await lab.createFinding()];
    await lab.inOrg((t) =>
      t.evidenceLink.createMany({
        data: Array.from({ length: 2_000 }, (_, n) => ({
          organizationId: lab.org.id,
          findingId: full.id,
          label: `Piece ${n}`,
          note: 'In the safe.',
          addedById: lab.tester.membershipId,
        })),
      }),
    );
    const add = { label: 'One more', note: 'In the safe.' };
    const refused = await lab.tester.client.call('post', `${finding.url}/evidence`, add);
    expect([refused.status, refused.body.error?.code]).toEqual([409, 'TOO_MUCH_EVIDENCE']);
  });

  it('is limited for failed retests, while a passed one always counts', async () => {
    const finding = await lab.createFinding({ status: 'retest' });
    const tried = { notes: 'The report still opens for others.', evidenceUrl };
    await lab.inOrg((t) =>
      t.retest.createMany({
        data: Array.from({ length: 100 }, () => ({
          organizationId: lab.org.id,
          findingId: finding.id,
          cycle: 1,
          testerId: lab.tester.membershipId,
          result: 'failed' as const,
          severityAtTest: finding.severity,
          ...tried,
        })),
      }),
    );
    const failed = await lab.act(lab.tester, finding, 'retests', { result: 'failed', ...tried });
    expect([failed.status, failed.body.error?.code]).toEqual([409, 'TOO_MANY_RETESTS']);
    const passed = await lab.act(lab.tester, finding, 'retests', { result: 'passed', ...tried });
    expect(passed.status).toBe(200);
  });
});

describe('notifications', () => {
  const kindsOf = async (by: Person) =>
    (await get(by, `${lab.base}/notifications`)).notifications.map(
      (one: { kind: string }) => one.kind,
    );

  it('ask the participants who may test, or else the admins', async () => {
    const finding = await lab.createFinding({ status: 'in_progress' });
    await lab.act(lab.auditor, finding, 'status', { status: 'retest' });
    expect(await kindsOf(lab.tester)).toEqual(['retest_wanted']);
    expect(await kindsOf(lab.auditor)).toEqual([]);
    expect(await kindsOf(lab.admin)).toEqual([]);

    const alone = await lab.createAssessment([lab.auditor]);
    const second = await lab.createFinding({ status: 'in_progress', assessmentId: alone.id });
    await lab.act(lab.auditor, second, 'status', { status: 'retest' });
    expect(await kindsOf(lab.admin)).toEqual(['retest_wanted']);
  });

  it('ask a manager who can be the second person, and tell owner and tester the answer', async () => {
    const finding = await lab.createFinding({ severity: 'critical', status: 'retest' });
    const notes = 'Asked for the report as another customer.';
    const test = () =>
      lab.act(lab.tester, finding, 'retests', { result: 'passed', notes, evidenceUrl });
    await test();
    expect(await kindsOf(lab.auditor)).toEqual(['confirmation_wanted']);
    expect(await kindsOf(lab.admin)).toEqual([]);
    await lab.act(lab.auditor, finding, 'confirmation', { confirmed: false, notes });
    for (const by of [lab.owner, lab.tester]) expect(await kindsOf(by)).toEqual(['fix_sent_back']);

    // The only manager among the participants owns it now, so the admins are asked.
    await lab.act(lab.admin, finding, 'edit', { ownerId: lab.auditor.membershipId });
    await lab.act(lab.manager, finding, 'status', { status: 'retest' });
    await test();
    expect(await kindsOf(lab.admin)).toEqual(['confirmation_wanted']);
    await lab.act(lab.admin, finding, 'confirmation', { confirmed: true });
    expect((await kindsOf(lab.tester))[0]).toBe('finding_closed');
    expect((await kindsOf(lab.auditor))[0]).toBe('finding_closed');
  });

  it('tell the owner how the retest went, and that it came back', async () => {
    const finding = await lab.createFinding({ status: 'retest' });
    const notes = 'Asked for the report as another customer.';
    await lab.act(lab.tester, finding, 'retests', { result: 'failed', notes });
    await lab.act(lab.owner, finding, 'status', { status: 'retest' });
    await lab.act(lab.auditor, finding, 'retests', { result: 'passed', notes });
    await lab.act(lab.tester, finding, 'reopen', { reason });
    expect(await kindsOf(lab.owner)).toEqual([
      'finding_reopened',
      'finding_closed',
      'retest_failed',
    ]);
    // The owner of the task has work again.
    expect(await kindsOf(lab.member)).toEqual(['finding_reopened']);
  });

  it('disappear when the person can no longer see the finding', async () => {
    const finding = await lab.createFinding({ task: null, status: 'in_progress' });
    await lab.act(lab.owner, finding, 'status', { status: 'retest' });
    expect(await kindsOf(lab.tester)).toEqual(['retest_wanted']);
    await lab.inOrg((t) =>
      t.assessmentParticipant.deleteMany({ where: { membershipId: lab.tester.membershipId } }),
    );
    expect(await kindsOf(lab.tester)).toEqual([]);
    expect(await get(lab.tester, `${lab.base}/notifications/unread`)).toMatchObject({
      newest: null,
    });
  });
});
