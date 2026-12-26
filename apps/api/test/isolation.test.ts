import { saveAuditEvent, saveSecurityEvent } from '@sentineldesk/database';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../src/routes';
import { createHarness, type Org } from './harness';

const h = createHarness();
let a: Org, b: Org;
let adminA: Awaited<ReturnType<typeof h.createPerson>>;
let memberB: Awaited<ReturnType<typeof h.createPerson>>;
/** Records of B that A must not reach, and the same parts of a path in A's own organization. */
let slugB = '';
const idsB: Record<string, string> = {};
/** A has no finding with this number. */
const numberB = 77;
const raw = new pg.Client({ connectionString: process.env.DATABASE_URL });

beforeAll(async () => {
  [a, b] = await Promise.all([h.createOrg(), h.createOrg()]);
  adminA = await h.createPerson(a, 'admin');
  memberB = await h.createPerson(b, 'member');
  const projectB = await h.createProject(b, memberB);
  const taskB = await h.createTask(b, projectB, memberB);
  slugB = projectB.slug;
  await h.db.forOrganization(b.id, async (t) => {
    const team = await t.team.create({ data: { organizationId: b.id, name: 'Team of B' } });
    const comment = await t.comment.create({
      data: { organizationId: b.id, taskId: taskB.id, authorId: memberB.membershipId, body: 'x' },
    });
    const organizationId = b.id;
    const { membershipId } = memberB;
    await t.teamMember.create({ data: { organizationId, teamId: team.id, membershipId } });
    await t.projectTeam.create({
      data: { organizationId, teamId: team.id, projectId: projectB.id },
    });
    await t.invitation.create({
      data: {
        organizationId,
        email: 'someone@halden.example',
        role: 'member',
        tokenHash: Buffer.from(crypto.randomUUID()),
        invitedById: membershipId,
        expiresAt: new Date(),
      },
    });
    await saveAuditEvent(t, {
      organizationId,
      actorName: 'x',
      action: 'x',
      recordType: 'x',
      recordId: team.id,
      requestId: 'x',
    });
    const notice = await t.notification.create({
      data: { organizationId, recipientId: membershipId, kind: 'assigned', taskId: taskB.id },
    });
    const system = await t.system.create({
      data: { organizationId, name: 'API of B', kind: 'api', environment: 'test' },
    });
    const day = new Date('2026-06-01');
    const assessment = await t.assessment.create({
      data: { organizationId, name: 'Assessment of B', startsOn: day, endsOn: day },
    });
    const inIt = { organizationId, assessmentId: assessment.id };
    await t.assessmentParticipant.create({ data: { ...inIt, membershipId } });
    await t.assessmentSystem.create({ data: { ...inIt, systemId: system.id } });
    const finding = await t.finding.create({
      data: {
        ...inIt,
        systemId: system.id,
        number: numberB,
        title: 'Finding of B',
        severity: 'low',
        ownerId: membershipId,
        dueOn: day,
      },
    });
    const about = { organizationId, findingId: finding.id };
    await t.findingInvolvement.create({
      data: { ...about, cycle: 1, membershipId, role: 'owner' },
    });
    // Not by the person who tested it: the database would refuse that.
    const second = await h.createPerson(b, 'manager');
    const retest = await t.retest.create({
      data: {
        ...about,
        cycle: 1,
        testerId: membershipId,
        result: 'failed',
        notes: 'Still there after the fix.',
        severityAtTest: 'low',
      },
    });
    await t.retestConfirmation.create({
      data: {
        ...about,
        retestId: retest.id,
        confirmerId: second.membershipId,
        confirmed: true,
      },
    });
    await t.closure.create({
      data: {
        ...about,
        cycle: 1,
        kind: 'false_alarm',
        reason: 'Not a real problem.',
        approverId: membershipId,
        severityAtClose: 'low',
      },
    });
    const evidence = await t.evidenceLink.create({
      data: { ...about, label: 'Screenshot', note: 'In the safe.', addedById: membershipId },
    });
    Object.assign(idsB, {
      systems: system.id,
      assessments: assessment.id,
      findings: evidence.id,
      notifications: notice.id,
      teams: team.id,
      tasks: taskB.id,
      comments: comment.id,
    });
  });
  await raw.connect();
});
afterAll(async () => {
  await raw.end();
  await h.close();
});

/** Fills in a path with records that exist, but in B. */
const pathTo = (path: string, org: string) =>
  path
    .replace(':org', org)
    .replace(':project', slugB)
    .replace(':number', String(numberB))
    .replace(':id', idsB[path.split('/')[3] ?? ''] ?? memberB.membershipId);

const asOrg = async (id: string | null, sql: string, values: unknown[] = []) => {
  await raw.query('BEGIN');
  try {
    if (id) await raw.query(`select set_config('app.org_id', $1, true)`, [id]);
    return await raw.query(sql, values);
  } finally {
    await raw.query('ROLLBACK');
  }
};

describe('the database, as the API user', () => {
  /** Read from the database, so that a new table cannot be forgotten here. */
  const tenantTables = async () => {
    const { rows } = await raw.query<{ name: string }>(`
      select c.relname as name from pg_class c
      join pg_attribute t on t.attrelid = c.oid and t.attname = 'organization_id'
      where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace order by 1`);
    expect(rows.length).toBeGreaterThanOrEqual(19);
    return rows.map(({ name }) => name);
  };

  it('shows nothing when no organization is set', async () => {
    for (const table of ['organization', ...(await tenantTables())])
      expect((await asOrg(null, `select * from ${table}`)).rowCount, table).toBe(0);
  });

  it('shows one organization to a query without a filter', async () => {
    for (const table of await tenantTables()) {
      const seen = `select distinct organization_id as id from ${table}`;
      // Without a row in B, the check after it would prove nothing.
      expect((await asOrg(b.id, seen)).rows, `${table} of B`).toEqual([{ id: b.id }]);
      const others = (await asOrg(a.id, seen)).rows.filter((row) => row.id !== a.id);
      expect(others, `${table} from A`).toEqual([]);
    }
    expect(
      (await h.db.forOrganization(a.id, (t) => t.organization.findMany())).map((o) => o.id),
    ).toEqual([a.id]);
  });

  it('forgets the organization when the transaction ends', async () => {
    await h.db.forOrganization(a.id, (t) => t.membership.findMany());
    const rows = await Promise.all(
      Array.from({ length: 20 }, () =>
        h.db.forPlatform((t) =>
          (
            t as unknown as { membership: { findMany(): Promise<unknown[]> } }
          ).membership.findMany(),
        ),
      ),
    );
    expect(rows.flat()).toEqual([]);
  });

  it('refuses to write into another organization', async () => {
    await expect(
      asOrg(
        a.id,
        `insert into membership (id, organization_id, user_id, role, updated_at) values (gen_random_uuid(), $1, $2, 'admin', now())`,
        [b.id, adminA.user.id],
      ),
    ).rejects.toThrow(/row-level security/);
    const changed = await asOrg(a.id, `update membership set role = 'admin' where id = $1`, [
      memberB.membershipId,
    ]);
    expect(changed.rowCount).toBe(0);
  });

  it('refuses links across organizations', async () => {
    await expect(
      asOrg(
        a.id,
        `insert into audit_event (id, organization_id, actor_id, actor_name, action, record_type, record_id, request_id) values (gen_random_uuid(), $1, $2, 'x', 'x', 'x', gen_random_uuid(), 'x')`,
        [a.id, memberB.membershipId],
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it('never changes or removes event rows', async () => {
    const changed: Record<string, string> = {
      retest: `result = 'passed'`,
      closure: `reason = 'x'`,
      retest_confirmation: 'confirmed = true',
      finding_involvement: 'cycle = 9',
      task_ownership: 'membership_id = membership_id',
      audit_seal: 'later = true',
    };
    for (const table of [
      'audit_event',
      'security_event',
      'retest',
      'closure',
      'retest_confirmation',
      'finding_involvement',
      'task_ownership',
      'audit_seal',
    ])
      for (const sql of [
        `update ${table} set ${changed[table] ?? "request_id = 'x'"}`,
        `delete from ${table}`,
        `truncate ${table}`,
      ])
        await expect(asOrg(a.id, sql), sql).rejects.toThrow(/permission denied/);
  });

  it('keeps the chain of account events from everyone who does not ask for it', async () => {
    await h.db.accountsTransaction((t) => saveSecurityEvent(t, { kind: 'x', requestId: 'x' }));
    for (const table of ['audit_seal', 'audit_chain'])
      for (const id of [null, a.id]) {
        const rows = await asOrg(id, `select * from ${table} where organization_id is null`);
        expect(rows.rowCount, table).toBe(0);
      }
  });

  it('moves only the end of a chain, and never removes one', async () => {
    const change = (what: string) => asOrg(b.id, `update audit_chain set ${what}`);
    expect((await change('number = number')).rowCount).toBe(1);
    await expect(change('organization_id = organization_id')).rejects.toThrow(/permission denied/);
    await expect(asOrg(b.id, 'delete from audit_chain')).rejects.toThrow(/permission denied/);
  });

  it('removes an invitation only when it ended long ago, and only its own', async () => {
    // The one of B has just ended.
    expect((await asOrg(b.id, 'delete from invitation')).rowCount).toBe(0);
    await h.db.forOrganization(b.id, (t) =>
      t.invitation.updateMany({ data: { expiresAt: new Date(Date.now() - 366 * 86_400_000) } }),
    );
    expect((await asOrg(a.id, 'delete from invitation')).rowCount).toBe(0);
    expect((await asOrg(null, 'delete from invitation')).rowCount).toBe(0);
    expect((await asOrg(b.id, 'delete from invitation')).rowCount).toBe(1);
  });

  it('never removes a finding', async () => {
    await expect(asOrg(b.id, 'delete from finding')).rejects.toThrow(/permission denied/);
  });

  it('changes nothing of a notification but when it was read and put away', async () => {
    const notice = [idsB.notifications];
    const set = (what: string) => `update notification set ${what} where id = $1`;
    expect((await asOrg(b.id, set('read_at = now()'), notice)).rowCount).toBe(1);
    expect((await asOrg(b.id, set('read_at = now(), archived_at = now()'), notice)).rowCount).toBe(
      1,
    );
    expect((await asOrg(a.id, set('read_at = now()'), notice)).rowCount).toBe(0);
    for (const what of ['recipient_id = recipient_id', 'task_id = task_id', 'kind = kind'])
      await expect(asOrg(b.id, set(what), notice), what).rejects.toThrow(/permission denied/);
  });

  it('has no special powers', async () => {
    const { rows } = await asOrg(
      null,
      `select rolsuper, rolbypassrls, rolcreatedb, rolcreaterole from pg_roles where rolname = current_user`,
    );
    expect(rows).toEqual([
      { rolsuper: false, rolbypassrls: false, rolcreatedb: false, rolcreaterole: false },
    ]);
    await expect(asOrg(null, 'create table x (id int)')).rejects.toThrow(/permission denied/);
  });

  it('protects every table that has an organization', async () => {
    const { rows } = await asOrg(
      null,
      `
      select c.relname from pg_class c join pg_attribute t on t.attrelid = c.oid and t.attname = 'organization_id'
      where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace and not c.relrowsecurity`,
    );
    expect(rows).toEqual([]);
  });
});

const anyId = '00000000-0000-4000-8000-000000000000';
/** A body each route accepts, so that the record is what fails. New record routes must be added. */
const validBody: Record<string, object | undefined> = {
  'PATCH /orgs/:org/members/:id': { role: 'member', version: 1 },
  'POST /orgs/:org/members/:id/suspend': undefined,
  'POST /orgs/:org/members/:id/restore': undefined,
  'POST /orgs/:org/members/:id/end-sessions': undefined,
  'POST /orgs/:org/invitations/:id/revoke': undefined,
  'PATCH /orgs/:org/teams/:id': { name: 'New name', version: 1 },
  'POST /orgs/:org/teams/:id/members': { add: [], remove: [] },
  'DELETE /orgs/:org/teams/:id': undefined,
  'GET /orgs/:org/projects/:project': undefined,
  'PATCH /orgs/:org/projects/:project': { name: 'New name', version: 1 },
  'POST /orgs/:org/projects/:project/access': {},
  'POST /orgs/:org/projects/:project/status': { status: 'completed', version: 1 },
  'POST /orgs/:org/projects/:project/tasks': {
    title: 'A task',
    ownerId: anyId,
    startsOn: '2026-01-01',
    endsOn: '2026-01-02',
  },
  'GET /orgs/:org/tasks/:id': undefined,
  'PATCH /orgs/:org/tasks/:id': { title: 'New title', version: 1 },
  'POST /orgs/:org/tasks/:id/status': { status: 'in_progress', version: 1 },
  'GET /orgs/:org/tasks/:id/history': undefined,
  'GET /orgs/:org/tasks/:id/comments': undefined,
  'POST /orgs/:org/tasks/:id/comments': { body: 'Hello' },
  'PATCH /orgs/:org/comments/:id': { body: 'Hello', version: 1 },
  'DELETE /orgs/:org/comments/:id': undefined,
  'POST /orgs/:org/notifications/:id/read': undefined,
  'POST /orgs/:org/notifications/:id/unread': undefined,
  'POST /orgs/:org/notifications/:id/archive': undefined,
  'POST /orgs/:org/notifications/:id/restore': undefined,
  'PATCH /orgs/:org/systems/:id': { name: 'New name', version: 1 },
  'GET /orgs/:org/assessments/:id': undefined,
  'PATCH /orgs/:org/assessments/:id': { name: 'New name', version: 1 },
  'POST /orgs/:org/assessments/:id/participants': {},
  'POST /orgs/:org/assessments/:id/status': { status: 'completed', version: 1 },
  'GET /orgs/:org/assessments/:id/report': undefined,
  'POST /orgs/:org/assessments/:id/findings': {
    title: 'A finding',
    systemId: anyId,
    severity: 'low',
    ownerId: anyId,
    dueOn: '2026-01-02',
  },
  'GET /orgs/:org/findings/:number': undefined,
  'PATCH /orgs/:org/findings/:number': { title: 'New title', version: 1 },
  'POST /orgs/:org/findings/:number/plan': {
    project: 'some-project',
    title: 'A task',
    ownerId: anyId,
    startsOn: '2026-01-01',
    endsOn: '2026-01-02',
    version: 1,
  },
  'POST /orgs/:org/findings/:number/task': { taskId: null, version: 1 },
  'POST /orgs/:org/findings/:number/status': { status: 'in_progress', version: 1 },
  'POST /orgs/:org/findings/:number/retests': {
    result: 'failed',
    notes: 'Still there after the fix.',
    version: 1,
  },
  'POST /orgs/:org/findings/:number/confirmation': { confirmed: true, version: 1 },
  'POST /orgs/:org/findings/:number/closure': {
    kind: 'false_alarm',
    reason: 'Not a real problem.',
    version: 1,
  },
  'POST /orgs/:org/findings/:number/reopen': { reason: 'The problem is back.', version: 1 },
  'POST /orgs/:org/findings/:number/evidence': { label: 'Screenshot', note: 'In the safe.' },
  'DELETE /orgs/:org/findings/:number/evidence/:id': undefined,
  'GET /orgs/:org/findings/:number/history': undefined,
};

describe('every route', () => {
  // One person asks for every route here, which is more than anyone may change in a minute.
  beforeEach(() => h.limits.clear('write', adminA.user.id));
  const inOrg = routes.filter((r) => typeof r.access === 'object');

  it.each(inOrg.map((r) => [`${r.endpoint.method} ${r.endpoint.path}`, r] as const))(
    '%s hides another organization',
    async (_name, { endpoint }) => {
      const path = pathTo(endpoint.path, b.slug);
      const res = await adminA.client.call(endpoint.method, path);
      expect(res.status).toBe(404);
      const missing = await adminA.client.call(
        endpoint.method,
        path.replace(b.slug, 'no-such-org'),
      );
      expect({ ...missing.body.error, requestId: 0 }).toEqual({ ...res.body.error, requestId: 0 });
    },
  );

  it.each(
    inOrg
      .filter((r) => /:(id|project|number)/.test(r.endpoint.path))
      .map((r) => [`${r.endpoint.method} ${r.endpoint.path}`, r] as const),
  )("%s hides another organization's record", async (name, { endpoint }) => {
    expect(Object.keys(validBody), 'add a valid body for this route').toContain(name);
    const path = pathTo(endpoint.path, a.slug);
    expect((await adminA.client.call(endpoint.method, path, validBody[name])).status).toBe(404);
  });

  it.each(
    routes
      .filter((r) => r.access !== 'public')
      .map((r) => [`${r.endpoint.method} ${r.endpoint.path}`, r] as const),
  )('%s needs a session', async (_name, { endpoint }) => {
    const path = pathTo(endpoint.path, a.slug);
    expect((await h.newClient().call(endpoint.method, path)).status).toBe(401);
  });

  it.each(
    routes
      .filter((r) => r.endpoint.method !== 'GET')
      .map((r) => [`${r.endpoint.method} ${r.endpoint.path}`, r] as const),
  )('%s refuses requests from other sites', async (_name, { endpoint }) => {
    const path = pathTo(endpoint.path, a.slug);
    const wrong: Record<string, string>[] = [
      { Origin: 'https://evil.example' },
      { 'X-SentinelDesk': '' },
      { 'Content-Type': 'text/plain' },
    ];
    for (const header of wrong)
      expect((await adminA.client.call(endpoint.method, path, undefined, header)).status).toBe(403);
  });
});
