import type { Role } from '@sentineldesk/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { createLab, type Lab } from '../findings/testing';
import { allAtOnce, auditOf, memberOf, type Person, setMember, withBrokenAudit } from './testing';

const h = createHarness();
let lab: Lab;
beforeEach(async () => {
  lab = await createLab(h);
});
afterAll(() => h.close());

const look = (person: Person) => person.client.call('get', `${lab.base}/leaving`);
const leave = (person: Person) => person.client.call('post', `${lab.base}/leave`);
const refusal = (res: { status: number; body: { error?: { code: string } } }) => [
  res.status,
  res.body.error?.code,
];
const nothing = { lastAdmin: false, projects: [], tasks: [], findings: [], more: 0, hidden: false };
const invite = (email: string, role: Role = 'member') =>
  lab.admin.client.call('post', `${lab.base}/invitations`, { email, role });
const accept = async (person: Person, count = 1) => {
  const { text } = await h.waitForMail(person.user.email, count);
  const token = text.match(/\/invitation#([\w-]{43})/)![1]!;
  return person.client.call('post', '/auth/invitation/accept', { token });
};

describe('leaving an organization', () => {
  it('ends access at once and keeps the name, the session and the other organizations', async () => {
    const { tester: person, org } = lab;
    const other = await h.createOrg();
    await h.db.forOrganization(other.id, (t) =>
      t.membership.create({
        data: { organizationId: other.id, userId: person.user.id, role: 'member' },
      }),
    );
    expect((await look(person)).body).toEqual(nothing);
    expect((await leave(person)).status).toBe(204);

    expect((await person.client.call('get', lab.base)).status).toBe(404);
    expect((await person.client.call('get', `/orgs/${other.slug}`)).status).toBe(200);
    const { organizations } = (await person.client.call('get', '/me')).body;
    expect(organizations.map(({ slug }: { slug: string }) => slug)).toEqual([other.slug]);
    expect((await auditOf(h, org)).at(-1)).toMatchObject({
      action: 'member.left',
      recordType: 'member',
      recordId: person.membershipId,
      actorId: person.membershipId,
      actorName: person.user.name,
      changes: { assessments: { from: lab.assessment.name, to: null } },
    });
    expect(await memberOf(h, org, person)).toMatchObject({
      status: 'suspended',
      leftAt: expect.any(Date),
      version: 2,
    });
    expect((await h.waitForMail(person.user.email)).subject).toBe(`You left ${org.name}`);
  });

  it('hides them from the lists and keeps them in the audit trail', async () => {
    const { tester: person, admin, base } = lab;
    await leave(person);
    const { members } = (await admin.client.call('get', `${base}/members`)).body;
    expect(members.map(({ id }: { id: string }) => id)).not.toContain(person.membershipId);
    const { people } = (await admin.client.call('get', `${base}/home`)).body;
    expect(people.suspended).toBe(0);
    const { events } = (await admin.client.call('get', `${base}/audit`)).body;
    expect(events[0]).toMatchObject({
      actor: person.user.name,
      action: 'member.left',
      record: { name: person.user.name },
    });
  });

  it('takes them out of teams, projects and unfinished assessments', async () => {
    const { org, inOrg, admin, base } = lab;
    const person = await h.createPerson(org, 'member');
    const mine = { membershipId: person.membershipId };
    const team = (
      await admin.client.call('post', `${base}/teams`, {
        name: 'Platform team',
        memberIds: [person.membershipId],
      })
    ).body;
    await h.createProject(org, admin, [person]);
    const [draft, done] = [
      await lab.createAssessment([person], 'draft', 'Next review'),
      await lab.createAssessment([person], 'completed', 'Last review'),
    ];
    expect((await leave(person)).status).toBe(204);
    expect(team.id).toBeTruthy();
    await inOrg(async (t) => {
      expect(await t.teamMember.count({ where: mine })).toBe(0);
      expect(await t.projectMember.count({ where: mine })).toBe(0);
      // Who took part in a finished one belongs to its report.
      expect(
        (await t.assessmentParticipant.findMany({ where: mine })).map((row) => row.assessmentId),
      ).toEqual([done.id]);
    });
    expect(draft.id).toBeTruthy();
    expect((await auditOf(h, org)).at(-1)!.changes).toMatchObject({
      teams: { from: 'Platform team', to: null },
      assessments: { from: 'Next review', to: null },
    });
  });

  it('revokes the invitations they sent', async () => {
    const boss = await h.createPerson(lab.org, 'admin');
    const email = `${crypto.randomUUID()}@halden.example`;
    await boss.client.call('post', `${lab.base}/invitations`, { email, role: 'member' });
    expect((await leave(boss)).status).toBe(204);
    const { invitations } = (await lab.admin.client.call('get', `${lab.base}/invitations`)).body;
    expect(invitations).toEqual([]);
  });

  it('changes nothing when the audit event cannot be saved', async () => {
    const res = await withBrokenAudit(`organization_id = '${lab.org.id}'`, () => leave(lab.tester));
    expect(res.status).toBe(500);
    expect((await look(lab.tester)).status).toBe(200);
    expect(h.outbox.filter(({ to }) => to === lab.tester.user.email)).toEqual([]);
  });

  it('refuses fields it does not know', async () => {
    const res = await lab.tester.client.call('post', `${lab.base}/leave`, {
      membershipId: lab.owner.membershipId,
    });
    expect(res.status).toBe(400);
  });
});

describe('what must be handed over first', () => {
  it('names the projects they lead', async () => {
    const { manager, project } = lab;
    expect((await look(manager)).body).toEqual({
      ...nothing,
      projects: [{ slug: project.slug, name: project.name }],
    });
    const res = await leave(manager);
    expect(refusal(res)).toEqual([409, 'HAND_OVER_FIRST']);
    expect(res.body.error.message).toContain(project.name);
    // A finished project cannot be changed, so it does not hold anyone back.
    await lab.setProject('completed');
    expect((await leave(manager)).status).toBe(204);
  });

  it('names their unfinished tasks', async () => {
    const { member, task, inOrg } = lab;
    expect((await look(member)).body).toEqual({
      ...nothing,
      tasks: [{ id: task.id, title: task.title }],
    });
    const res = await leave(member);
    expect(refusal(res)).toEqual([409, 'HAND_OVER_FIRST']);
    expect(res.body.error.message).toContain(task.title);
    await inOrg((t) =>
      t.task.update({ where: { id: task.id }, data: { status: 'done', doneAt: new Date() } }),
    );
    expect((await leave(member)).status).toBe(204);
  });

  it('names their open findings', async () => {
    const { owner, close } = lab;
    const finding = await lab.createFinding({ status: 'retest' });
    expect((await look(owner)).body).toEqual({
      ...nothing,
      findings: [{ number: finding.number, title: finding.title }],
    });
    const res = await leave(owner);
    expect(refusal(res)).toEqual([409, 'HAND_OVER_FIRST']);
    expect(res.body.error.message).toContain(`SD-${finding.number}`);
    await close(finding);
    expect((await leave(owner)).status).toBe(204);
  });

  it('does not name what they can no longer see', async () => {
    const { member, task, project } = lab;
    await lab.leave(member);
    expect((await look(member)).body).toEqual({ ...nothing, hidden: true });
    const res = await leave(member);
    expect(refusal(res)).toEqual([409, 'HAND_OVER_FIRST']);
    expect(res.text).not.toContain(task.title);
    expect(res.text).not.toContain(project.name);
    expect(res.body.error.message).toContain('no longer see');
  });

  it('counts what does not fit', async () => {
    const { member, org, project } = lab;
    for (let i = 0; i < 21; i++) await h.createTask(org, project, member, { title: `Task ${i}` });
    const { tasks, more } = (await look(member)).body;
    expect([tasks.length, more]).toEqual([20, 2]);
  });
});

describe('the last admin', () => {
  it('cannot leave', async () => {
    expect((await look(lab.admin)).body.lastAdmin).toBe(true);
    expect(refusal(await leave(lab.admin))).toEqual([409, 'LAST_ADMIN']);
    // Someone who cannot sign in is no help.
    const boss = await h.createPerson(lab.org, 'admin');
    await h.db.accounts.user.update({
      where: { id: boss.user.id },
      data: { status: 'suspended' },
    });
    expect(refusal(await leave(lab.admin))).toEqual([409, 'LAST_ADMIN']);
  });

  it('is found also when two admins leave at once', async () => {
    const boss = await h.createPerson(lab.org, 'admin');
    const results = await allAtOnce(h, lab.org, [() => leave(lab.admin), () => leave(boss)]);
    expect(results.map(({ status }) => status).sort()).toEqual([204, 409]);
  });

  it('is found also when one leaves while the other is demoted', async () => {
    const boss = await h.createPerson(lab.org, 'admin');
    const results = await allAtOnce<{ status: number }>(h, lab.org, [
      () => leave(lab.admin),
      () =>
        lab.admin.client.call('patch', `${lab.base}/members/${boss.membershipId}`, {
          role: 'member',
          version: 1,
        }),
    ]);
    // The demotion comes either too early or from someone who is gone.
    expect(results.map(({ status }) => status).filter((s) => s < 300)).toHaveLength(1);
    const left = await lab.inOrg((t) =>
      t.membership.count({ where: { role: 'admin', status: 'active' } }),
    );
    expect(left).toBe(1);
  });
});

describe('two things at once', () => {
  it('leaves once', async () => {
    const results = await allAtOnce(h, lab.org, [() => leave(lab.tester), () => leave(lab.tester)]);
    expect(results.map(({ status }) => status).sort()).toEqual([204, 404]);
  });

  it('never leaves a task that someone gives them at that moment', async () => {
    const { tester, manager, task, base, inOrg } = lab;
    await inOrg((t) =>
      t.projectMember.create({
        data: {
          organizationId: lab.org.id,
          projectId: lab.project.id,
          membershipId: tester.membershipId,
        },
      }),
    );
    const give = () =>
      manager.client.call('patch', `${base}/tasks/${task.id}`, {
        ownerId: tester.membershipId,
        version: 1,
      });
    const [left, given] = await Promise.all([leave(tester), give()]);
    const { ownerId } = await lab.taskNow();
    if (left!.status === 204) {
      expect(given!.status).toBe(400);
      expect(ownerId).not.toBe(tester.membershipId);
    } else {
      expect([left!.status, given!.status]).toEqual([409, 200]);
    }
  });
});

describe('someone who left', () => {
  const act = (action: string) =>
    lab.admin.client.call('post', `${lab.base}/members/${lab.tester.membershipId}/${action}`);

  it('cannot be pulled back in, changed or signed out by the organization', async () => {
    await leave(lab.tester);
    for (const action of ['restore', 'suspend', 'end-sessions'])
      expect((await act(action)).status, action).toBe(404);
    const role = await lab.admin.client.call(
      'patch',
      `${lab.base}/members/${lab.tester.membershipId}`,
      { role: 'admin', version: 2 },
    );
    expect(role.status).toBe(404);
    expect((await lab.tester.client.call('get', '/me')).status).toBe(200);
    expect((await lab.tester.client.call('get', lab.base)).status).toBe(404);
  });

  it('comes back only by accepting a new invitation, with its role and without old access', async () => {
    const { tester: person, org, base } = lab;
    await setMember(h, org, person, { role: 'manager' });
    await leave(person);
    expect((await invite(person.user.email, 'member')).status).toBe(200);
    expect((await person.client.call('get', base)).status).toBe(404);

    // The first email says that they left.
    expect((await accept(person, 2)).status).toBe(200);
    expect((await person.client.call('get', base)).status).toBe(200);
    expect(await memberOf(h, org, person)).toMatchObject({
      role: 'member',
      status: 'active',
      leftAt: null,
    });
    const { assessments } = (await person.client.call('get', `${base}/assessments`)).body;
    expect(assessments).toEqual([]);
    expect((await act('suspend')).status).toBe(200);
  });

  it('finds no unread notifications from before', async () => {
    const { tester: person, org, task, inOrg, base } = lab;
    await inOrg((t) =>
      t.notification.create({
        data: {
          organizationId: org.id,
          recipientId: person.membershipId,
          kind: 'assigned',
          taskId: task.id,
        },
      }),
    );
    await leave(person);
    const unread = await inOrg((t) =>
      t.notification.count({ where: { recipientId: person.membershipId, readAt: null } }),
    );
    expect(unread).toBe(0);
    expect(base).toBeTruthy();
  });
});
