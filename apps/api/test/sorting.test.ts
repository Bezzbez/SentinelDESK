import type { Finding, Member, Task } from '@sentineldesk/contracts';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { toCursor } from '../src/core/paging';
import { fromDay } from '../src/core/dates';
import { createLab, day, type Lab } from '../src/modules/findings/testing';
import { type Person, setMember } from '../src/modules/organizations/testing';
import { createHarness } from './harness';

const h = createHarness();
let lab: Lab;
/** Someone whose work is only in a project that the manager and the member cannot see. */
let hiddenOwner: Person;
/** Two people with the same name. */
let twins: Person[];
const longest = '北'.repeat(200);

const rename = (person: Person, name: string) =>
  h.db.accounts.user.update({ where: { id: person.user.id }, data: { name } });

beforeAll(async () => {
  lab = await createLab(h);
  const { org } = lab;
  twins = [await h.createPerson(org), await h.createPerson(org)];
  hiddenOwner = lab.outsider;
  await Promise.all([
    ...twins.map((person) => rename(person, 'Émile Roy')),
    rename(lab.member, 'emil Berg'),
    rename(lab.manager, 'Åsa Berg'),
    rename(lab.owner, 'Zoe Ek'),
    rename(hiddenOwner, 'Mia Hidden'),
  ]);
  await lab.inOrg((t) =>
    t.projectMember.createMany({
      data: twins.map(({ membershipId }) => ({
        organizationId: org.id,
        projectId: lab.project.id,
        membershipId,
      })),
    }),
  );
  const hidden = await h.createProject(org, lab.otherManager, [hiddenOwner]);
  const owners = [lab.member, lab.manager, ...twins];
  const priorities = ['low', 'urgent', 'normal', 'high', 'urgent'] as const;
  const titles = ['Same', 'same', 'Élan', 'Eva', 'Same', "=1+1; it's", '100%', longest, longest];
  const severities = ['critical', 'low', 'high', 'medium', 'low', 'critical'] as const;
  for (let i = 0; i < 18; i++) {
    const owner = owners[i % owners.length]!;
    const title = titles[i % titles.length]!;
    const endsIn = [3, 3, 1, 9][i % 4]!;
    const task = await h.createTask(org, lab.project, owner, { title, endsIn });
    await lab.inOrg((t) =>
      t.task.update({ where: { id: task.id }, data: { priority: priorities[i % 5]! } }),
    );
    await lab.createFinding({
      title,
      owner: i % 3 ? owner : lab.owner,
      severity: severities[i % severities.length]!,
      dueIn: [5, 5, -2][i % 3]!,
    });
  }
  const secret = await h.createTask(org, hidden, hiddenOwner, { title: 'Hidden', endsIn: 3 });
  const elsewhere = await lab.createAssessment([lab.otherManager]);
  await lab.createFinding({
    title: 'Hidden',
    owner: hiddenOwner,
    task: secret,
    assessmentId: elsewhere.id,
  });
}, 60_000);
afterAll(() => h.close());

type Page = { rows: Record<string, unknown>[]; next: string | null };
const page = async (by: Person, list: string, query: Record<string, string>): Promise<Page> => {
  const res = await by.client.call('get', `${lab.base}/${list}?${new URLSearchParams(query)}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return { rows: res.body[list], next: res.body.next };
};
/** Every page, three rows at a time. */
async function walk<T>(by: Person, list: string, query: Record<string, string>) {
  const rows: unknown[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 40; i++) {
    const { rows: found, next } = await page(by, list, {
      ...query,
      limit: '3',
      ...(cursor && { cursor }),
    });
    rows.push(...found);
    if (!next) return rows as T[];
    cursor = next;
  }
  throw new Error('The pages never end.');
}

const names = new Intl.Collator('en');
/** Compares like the lists: one value after the other. */
const inTurn =
  <T>(...by: ((a: T, b: T) => number)[]) =>
  (a: T, b: T) =>
    by.reduce((found, compare) => found || compare(a, b), 0);
const plain = (a: string | number, b: string | number) => (a < b ? -1 : a > b ? 1 : 0);
const back =
  <T>(compare: (a: T, b: T) => number) =>
  (a: T, b: T) =>
    compare(b, a);

const priority = ['low', 'normal', 'high', 'urgent'];
const severity = ['low', 'medium', 'high', 'critical'];
const taskBy: Record<string, (a: Task, b: Task) => number> = {
  endsOn: (a, b) => plain(a.endsOn, b.endsOn),
  priority: (a, b) => priority.indexOf(a.priority) - priority.indexOf(b.priority),
  owner: (a, b) => names.compare(a.owner.name, b.owner.name),
  title: (a, b) => names.compare(a.title, b.title),
};
const findingBy: Record<string, (a: Finding, b: Finding) => number> = {
  dueOn: (a, b) => plain(a.dueOn, b.dueOn),
  severity: (a, b) => severity.indexOf(a.severity) - severity.indexOf(b.severity),
  owner: (a, b) => names.compare(a.owner.name, b.owner.name),
  title: (a, b) => names.compare(a.title, b.title),
};

describe('tasks', () => {
  it.each(Object.keys(taskBy).flatMap((key) => [key, `-${key}`]))(
    'by %s: each once, in order, whatever is equal',
    async (sort) => {
      const key = sort.replace('-', '');
      const compare = sort.startsWith('-') ? back(taskBy[key]!) : taskBy[key]!;
      const rows = await walk<Task>(lab.manager, 'tasks', { sort });
      expect(rows).toHaveLength(19);
      expect(new Set(rows.map(({ id }) => id)).size).toBe(19);
      const wanted = rows.toSorted(inTurn(compare, taskBy.endsOn!, (a, b) => plain(a.id, b.id)));
      expect(rows.map(({ id }) => id)).toEqual(wanted.map(({ id }) => id));
      expect(await walk(lab.manager, 'tasks', { sort })).toEqual(
        (await page(lab.manager, 'tasks', { sort })).rows,
      );
    },
  );

  it('keep their first order when none is asked for', async () => {
    const { rows } = await page(lab.manager, 'tasks', {});
    expect(rows).toEqual((await page(lab.manager, 'tasks', { sort: 'endsOn' })).rows);
  });

  it('sort what the filters leave', async () => {
    const rows = await walk<Task>(lab.manager, 'tasks', { sort: '-title', priority: 'urgent' });
    expect(rows.length).toBeGreaterThan(4);
    expect(rows.every((task) => task.priority === 'urgent')).toBe(true);
    expect(rows).toEqual(rows.toSorted(inTurn(back(taskBy.title!), () => 0)));
  });
});

describe('findings', () => {
  it.each(Object.keys(findingBy).flatMap((key) => [key, `-${key}`]))(
    'by %s: each once, in order, whatever is equal',
    async (sort) => {
      const key = sort.replace('-', '');
      const compare = sort.startsWith('-') ? back(findingBy[key]!) : findingBy[key]!;
      const rows = await walk<Finding>(lab.manager, 'findings', { sort });
      expect(rows).toHaveLength(18);
      const wanted = rows.toSorted(
        inTurn(compare, back(findingBy.severity!), findingBy.dueOn!, (a, b) =>
          plain(a.number, b.number),
        ),
      );
      const numbers = wanted.map(({ number }) => number);
      expect(rows.map(({ number }) => number)).toEqual(numbers);
      expect(new Set(numbers).size).toBe(18);
    },
  );

  it('keep their first order when none is asked for', async () => {
    const { rows } = await page(lab.manager, 'findings', {});
    expect(rows).toEqual((await page(lab.manager, 'findings', { sort: '-severity' })).rows);
    expect(rows[0]).toMatchObject({ severity: 'critical' });
  });
});

describe('what the reader cannot see', () => {
  it.each(['tasks', 'findings'])('leaves no trace in the order of %s', async (list) => {
    for (const sort of ['owner', '-owner', 'title', '-title']) {
      expect(await walk(lab.admin, list, { sort, search: 'Hidden' })).toHaveLength(1);
      expect(await walk(lab.manager, list, { sort, search: 'Hidden' })).toEqual([]);
      // A place made by hand next to the hidden row gives only rows that are in the list anyway.
      const all = await walk<Record<string, unknown>>(lab.manager, list, { sort });
      const last = all.at(-1)!;
      const about = sort.endsWith('owner') ? 'Mia Hidden' : 'Hidden';
      const at = toCursor(
        list === 'tasks'
          ? [about, `${day(3)}T00:00:00.000Z`, String(last.id)]
          : [about, 'critical', `${day(5)}T00:00:00.000Z`, String(last.number)],
      );
      const { rows } = await page(lab.manager, list, { sort, cursor: at });
      expect(rows).toEqual(all.slice(all.length - rows.length));
      expect(JSON.stringify(rows)).not.toContain('Hidden');
    }
  });

  it('refuses the place of a hidden finding in every order', async () => {
    for (const sort of ['owner', '-title', 'dueOn']) {
      const { next } = await page(lab.admin, 'findings', { sort, search: 'e', limit: '1' });
      const hidden = await page(lab.admin, 'findings', { search: 'Hidden' });
      const values = JSON.parse(Buffer.from(next!, 'base64url').toString()) as string[];
      const cursor = toCursor([...values.slice(0, -1), String(hidden.rows[0]!.number)]);
      const res = await lab.manager.client.call(
        'get',
        `${lab.base}/findings?sort=${sort}&cursor=${cursor}`,
      );
      expect([res.status, res.body.error.code]).toEqual([400, 'INVALID']);
    }
  });
});

describe('people', () => {
  const at = (person: Person, time: string) =>
    h.db.accounts.session.updateMany({
      where: { userId: person.user.id },
      data: { lastUsedAt: new Date(time) },
    });
  const order = async (by: Person, sort: string) => {
    const rows = await walk<Member>(by, 'members', { sort });
    const known = [lab.member, lab.owner, ...twins, hiddenOwner].map((p) => p.membershipId);
    return rows.filter(({ id }) => known.includes(id)).map(({ id }) => known.indexOf(id));
  };

  it('are sorted by role and then by name', async () => {
    for (const by of [lab.admin, lab.member])
      for (const sort of ['role', '-role']) {
        const rows = await walk<Member>(by, 'members', { sort });
        const roles = ['admin', 'manager', 'member'];
        const role = (a: Member, b: Member) => roles.indexOf(a.role) - roles.indexOf(b.role);
        const wanted = rows.toSorted(
          inTurn(
            sort === 'role' ? role : back(role),
            (a, b) => names.compare(a.name, b.name),
            (a, b) => plain(a.id, b.id),
          ),
        );
        expect(rows).toHaveLength(11);
        expect(rows.map(({ id }) => id)).toEqual(wanted.map(({ id }) => id));
      }
    const down = await walk<Member>(lab.admin, 'members', { sort: '-name' });
    expect(down[0]!.name).toBe('Zoe Ek');
  });

  it('are sorted by last sign-in, with nobody unseen or suspended in between', async () => {
    const [first, second] = twins.toSorted((a, b) => plain(a.membershipId, b.membershipId));
    await at(lab.member, '2026-01-03T10:00:00.123Z');
    // Equal: then the name decides, and then the id.
    for (const person of [first!, second!, lab.owner]) await at(person, '2026-01-02T10:00:00Z');
    // The latest of all, but suspended, so the list does not show when.
    await at(hiddenOwner, '2027-01-04T10:00:00Z');
    await setMember(h, lab.org, hiddenOwner, { status: 'suspended' });
    try {
      const [a, b] = [twins.indexOf(first!) + 2, twins.indexOf(second!) + 2];
      expect(await order(lab.admin, '-lastSeen')).toEqual([0, a, b, 1, 4]);
      expect(await order(lab.manager, 'lastSeen')).toEqual([a, b, 1, 0, 4]);
    } finally {
      await setMember(h, lab.org, hiddenOwner, { status: 'active' });
      const now = new Date().toISOString();
      for (const person of [lab.member, lab.owner, hiddenOwner, ...twins]) await at(person, now);
    }
  });

  it('without a sign-in come last in both directions, each once', async () => {
    const never: string[] = [];
    for (const name of ['Same Name', 'Bo', 'Same Name', 'Same Name', 'Yi', 'Same Name', 'Al']) {
      const email = `never-${never.length}-${lab.org.slug}@halden.example`;
      const user = await h.db.accounts.user.create({ data: { name, email } });
      const { id } = await lab.inOrg((t) =>
        t.membership.create({
          data: { organizationId: lab.org.id, userId: user.id, role: 'member' },
        }),
      );
      never.push(id);
    }
    const wanted = (await walk<Member>(lab.admin, 'members', { sort: 'name' }))
      .filter(({ id }) => never.includes(id))
      .map(({ id }) => id);
    expect(wanted).toHaveLength(7);
    for (const sort of ['lastSeen', '-lastSeen']) {
      const rows = await walk<Member>(lab.admin, 'members', { sort });
      expect(new Set(rows.map(({ id }) => id)).size).toBe(18);
      expect(rows.slice(-7).map(({ id }) => id)).toEqual(wanted);
      expect(rows.slice(0, -7).every(({ lastSeenAt }) => lastSeenAt)).toBe(true);
    }
  });

  it('keep their last sign-in after their sessions were removed', async () => {
    // Migration 0015 writes it down when it removes the last old session.
    const long = '2025-02-03T10:00:00.000Z';
    const user = await h.db.accounts.user.create({
      data: { name: 'Away', email: `away-${lab.org.slug}@halden.example`, lastSeenAt: long },
    });
    const { id } = await lab.inOrg((t) =>
      t.membership.create({
        data: { organizationId: lab.org.id, userId: user.id, role: 'member' },
      }),
    );
    const seen = (rows: Member[]) => rows.filter(({ lastSeenAt }) => lastSeenAt);
    const up = await walk<Member>(lab.admin, 'members', { sort: 'lastSeen' });
    expect(up[0]).toMatchObject({ id, lastSeenAt: long });
    const down = await walk<Member>(lab.admin, 'members', { sort: '-lastSeen' });
    expect(seen(down).at(-1)).toMatchObject({ id, lastSeenAt: long });
  });

  it('are not sorted by last sign-in for those who do not see it', async () => {
    for (const sort of ['lastSeen', '-lastSeen']) {
      const res = await lab.member.client.call('get', `${lab.base}/members?sort=${sort}`);
      expect([res.status, res.body.error.code]).toEqual([403, 'NOT_ALLOWED']);
    }
  });
});

describe('assessments', () => {
  it('are sorted by name and by start', async () => {
    for (const name of ['Beta', 'alpha', 'Beta']) await lab.createAssessment([], 'draft', name);
    const list = async (sort: string) =>
      (await walk<{ name: string }>(lab.admin, 'assessments', { sort })).map(({ name }) => name);
    const up = ['alpha', 'Beta', 'Beta', 'Winter review', 'Winter review'];
    expect(await list('name')).toEqual(up);
    expect(await list('-name')).toEqual(up.toReversed());
    expect(await list('startsOn')).toHaveLength(5);
    await lab.inOrg((t) =>
      t.assessment.updateMany({ where: { name: 'alpha' }, data: { startsOn: fromDay(day(-90)) } }),
    );
    expect((await list('startsOn'))[0]).toBe('alpha');
    expect((await list('-startsOn')).at(-1)).toBe('alpha');
  });
});

describe('the address', () => {
  it.each([
    ['tasks', 'status'],
    ['tasks', '--title'],
    ['findings', 'project'],
    ['members', 'email'],
    ['assessments', 'status'],
  ])('refuses %s by %s', async (list, sort) => {
    const res = await lab.admin.client.call('get', `${lab.base}/${list}?sort=${sort}`);
    expect(res.status).toBe(400);
  });

  it('refuses a place that no row can have, and one of another order', async () => {
    const { id } = lab.task;
    const date = '2026-01-01T00:00:00.000Z';
    for (const [list, sort, values] of [
      ['tasks', 'priority', ['highest', date, id]],
      ['tasks', 'priority', ['high', 'soon', id]],
      ['tasks', 'title', [date, id]],
      ['tasks', 'endsOn', ['Same', date, id]],
      ['findings', 'severity', ['worst', date, '1']],
      ['findings', 'title', ['Same', 'low', date, 'one']],
      ['members', 'role', ['owner', 'x', id]],
      ['members', 'lastSeen', ['yesterday', 'x', id]],
      ['members', 'lastSeen', ['', 'x', 'y']],
    ] as [string, string, string[]][]) {
      const query = new URLSearchParams({ sort, cursor: toCursor(values) });
      const res = await lab.admin.client.call('get', `${lab.base}/${list}?${query}`);
      expect([list, sort, res.status]).toEqual([list, sort, 400]);
    }
  });

  it('takes the same number of queries for one row and for many', async () => {
    const query = vi.spyOn(pg.Client.prototype, 'query');
    const count = async (list: string, sort: string, limit: string) => {
      query.mockClear();
      await page(lab.admin, list, { sort, limit });
      return query.mock.calls.length;
    };
    try {
      for (const [list, sort] of [
        ['tasks', 'owner'],
        ['findings', 'title'],
        ['members', '-lastSeen'],
        ['assessments', 'name'],
      ] as const)
        expect(await count(list, sort, '100'), list).toBe(await count(list, sort, '1'));
    } finally {
      query.mockRestore();
    }
  });
});
