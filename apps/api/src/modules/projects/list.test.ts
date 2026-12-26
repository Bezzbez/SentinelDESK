import type { Project } from '@sentineldesk/contracts';
import type { TenantDb } from '@sentineldesk/database';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { fromDay, todayIn } from '../../core/dates';
import { toCursor } from '../../core/paging';
import { createTeam as createPeople, type Person } from '../organizations/testing';
import type { Context } from './access';
import { listProjects } from './service';
import { refusal } from './testing';

const h = createHarness();
let all: Awaited<ReturnType<typeof createPeople>>;
beforeEach(async () => {
  all = await createPeople(h);
});
afterAll(() => h.close());

const list = (person: Person, query = '') =>
  person.client.call('get', `/orgs/${all.org.slug}/projects${query}`);
const named = async (name: string, lead = all.manager, status: Project['status'] = 'active') => {
  const project = await h.createProject(all.org, lead);
  return h.db.forOrganization(all.org.id, (t) =>
    t.project.update({ where: { id: project.id }, data: { name, status } }),
  );
};
const readAll = async (person: Person, limit: number, between?: () => Promise<unknown>) => {
  const rows: Project[] = [];
  let query = `?limit=${limit}`;
  for (;;) {
    const { status, body } = await list(person, query);
    expect(status).toBe(200);
    rows.push(...body.projects);
    if (!body.next) return rows;
    query = `?limit=${limit}&cursor=${body.next}`;
    await between?.();
  }
};

describe('pages of projects', () => {
  const names = [
    'alpha',
    'Alpha',
    'ALPHA',
    'Álpha',
    'álpha',
    'a\u0301lpha',
    'beta',
    'Beta',
    'same',
    'same',
    'same',
    'Zulu',
    'éclair',
    'Проект',
    '安全',
    "O'Neil 100%_\\",
  ];

  it('skips and repeats nothing, for capitals, accents and equal names', async () => {
    for (const name of names) await named(name);
    const whole = await readAll(all.manager, 100);
    expect(whole.map((row) => row.name).sort()).toEqual([...names].sort());
    const order = whole.map((row) => row.id);
    for (const limit of [1, 2, 3, 7])
      expect((await readAll(all.manager, limit)).map((row) => row.id)).toEqual(order);
    const same = whole.filter((row) => row.name === 'same').map((row) => row.id);
    expect(same).toEqual([...same].sort());
  });

  it('finds part of a name or summary, of any letter as it is, and only what I may see', async () => {
    for (const name of names) await named(name);
    const found = async (person: Person, search: string) => {
      const { status, body } = await list(person, `?search=${encodeURIComponent(search)}`);
      expect(status).toBe(200);
      return body.projects.map((row: Project) => row.name);
    };
    expect((await found(all.manager, ' ALPH ')).sort()).toEqual(['ALPHA', 'Alpha', 'alpha']);
    // These have a meaning in a database pattern, and none here.
    expect(await found(all.manager, '%_\\')).toEqual(["O'Neil 100%_\\"]);
    expect(await found(all.manager, '_lpha')).toEqual([]);
    expect(await found(all.member, 'alpha')).toEqual([]);
    const { id } = await named('Hidden name');
    await h.db.forOrganization(all.org.id, (t) =>
      t.project.update({ where: { id }, data: { summary: 'Replaces the old portal' } }),
    );
    expect(await found(all.manager, 'OLD portal')).toEqual(['Hidden name']);
    expect((await list(all.manager, `?search=${'x'.repeat(121)}`)).status).toBe(400);
  });

  it('works with the longest names', async () => {
    for (const letter of ['安', 'x', '"']) await named(letter.repeat(120));
    expect(await readAll(all.manager, 1)).toHaveLength(3);
  });

  it('goes on after a project that was completed between two pages', async () => {
    const [a, b, c] = [await named('a'), await named('b'), await named('c')];
    const complete = () =>
      h.db.forOrganization(all.org.id, (t) =>
        t.project.update({ where: { id: a.id }, data: { status: 'completed' } }),
      );
    const seen = await readAll(all.manager, 1, complete);
    expect(seen.map((row) => row.id)).toEqual([a.id, b.id, c.id]);
  });

  it('shows one status at a time, active when not told', async () => {
    await named('Now');
    await named('Done', all.manager, 'completed');
    await named('Old', all.manager, 'archived');
    const shown = async (query: string) =>
      (await list(all.admin, query)).body.projects.map((row: Project) => row.name);
    expect(await shown('')).toEqual(['Now']);
    expect(await shown('?status=completed')).toEqual(['Done']);
    expect(await shown('?status=archived')).toEqual(['Old']);
  });

  it('refuses made-up cursors, and one that names a hidden project', async () => {
    const hidden = await named('Hidden', all.admin);
    await named('Mine');
    const cursors = [
      'x',
      toCursor(['x']),
      toCursor([hidden.id, 'x']),
      toCursor([crypto.randomUUID()]),
      toCursor([hidden.id]),
    ];
    const answers = await Promise.all(
      cursors.map((cursor) => list(all.manager, `?cursor=${cursor}`)),
    );
    for (const res of answers) expect(refusal(res)).toEqual([400, 'INVALID']);
    expect(new Set(answers.map((res) => res.body.error.message)).size).toBe(1);
  });
});

describe('task counts', () => {
  it('counts tasks, and a project with a late one is at risk', async () => {
    const [late, fine] = [await named('Late'), await named('On time')];
    await h.createTask(all.org, late, all.member, { endsIn: -3 });
    await h.createTask(all.org, late, all.member, { endsIn: -3, status: 'done' });
    await h.createTask(all.org, late, all.member, { endsIn: 9, status: 'in_review' });
    await h.createTask(all.org, fine, all.member, { endsIn: -3, status: 'done' });
    const { projects } = (await list(all.manager)).body;
    expect(projects).toMatchObject([
      { name: 'Late', health: 'at_risk', tasks: { total: 3, done: 1, late: 1 } },
      { name: 'On time', health: null, tasks: { total: 1, done: 1, late: 0 } },
    ]);
    const one = await all.manager.client.call('get', `/orgs/${all.org.slug}/projects/${late.slug}`);
    expect(one.body).toMatchObject(projects[0]);
  });

  it('lists only those at risk, in pages, and only the ones someone can see', async () => {
    for (const name of ['One', 'Two', 'Three'])
      await h.createTask(all.org, await named(name), all.member, { endsIn: -1 });
    await h.createTask(all.org, await named('Today'), all.member, { endsIn: 0 });
    await h.createTask(all.org, await named('Ended', all.manager, 'completed'), all.member, {
      endsIn: -1,
    });
    const names = async (person: Person, query: string) => {
      const { status, body } = await list(person, query);
      expect(status).toBe(200);
      return [body.projects.map((p: Project) => p.name), body.next];
    };
    const [first, next] = await names(all.manager, '?health=at_risk&limit=2');
    expect(first).toEqual(['One', 'Three']);
    expect(await names(all.manager, `?health=at_risk&limit=2&cursor=${next}`)).toEqual([
      ['Two'],
      null,
    ]);
    expect(await names(all.manager, '?health=at_risk&status=completed')).toEqual([[], null]);
    // Owning a task is not access to its project.
    expect(await names(all.member, '?health=at_risk')).toEqual([[], null]);
  });

  it('calls nothing late in a project that is not active', async () => {
    const project = await named('Ended', all.manager, 'completed');
    await h.createTask(all.org, project, all.member, { endsIn: -3 });
    const [row] = (await list(all.manager, '?status=completed')).body.projects;
    expect(row).toMatchObject({ health: null, tasks: { total: 1, done: 0, late: 0 } });
  });

  it('uses the day where the organization is', async () => {
    // 25 hours apart, so it is never the same day in both.
    const [first, last] = ['Pacific/Kiritimati', 'Pacific/Pago_Pago'];
    const project = await named('Around the world');
    const task = await h.createTask(all.org, project, all.member);
    await h.db.forOrganization(all.org.id, (t) =>
      t.task.update({ where: { id: task.id }, data: { endsOn: fromDay(todayIn(last)) } }),
    );
    const lateIn = async (timeZone: string) => {
      await h.db.forOrganization(all.org.id, (t) =>
        t.organization.update({ where: { id: all.org.id }, data: { timeZone } }),
      );
      return (await list(all.manager)).body.projects[0].tasks.late;
    };
    expect(await lateIn(first)).toBe(1);
    expect(await lateIn(last)).toBe(0);
  });

  it('asks the database the same number of questions for any number of projects', async () => {
    const count = () =>
      h.db.forOrganization(all.org.id, async (t) => {
        let questions = 0;
        const counting = <T extends object>(target: T): T =>
          new Proxy(target, {
            get: (from, key) => {
              const value = Reflect.get(from, key) as unknown;
              if (typeof value === 'function')
                return (...args: unknown[]) => {
                  questions++;
                  return value.apply(from, args) as unknown;
                };
              return value && typeof value === 'object' ? counting(value) : value;
            },
          });
        const context = {
          tenant: counting<TenantDb>(t),
          organization: all.org,
          membership: { id: all.manager.membershipId, role: 'manager' },
        } as unknown as Context;
        const { projects } = await listProjects(context, { status: 'active', limit: 50 });
        return [projects.length, questions];
      });
    const [none, questions] = await count();
    expect(none).toBe(0);
    for (let i = 0; i < 5; i++) {
      const project = await named(`Project ${i}`);
      await h.createTask(all.org, project, all.member);
      await h.createTask(all.org, project, all.member, { endsIn: -2 });
    }
    expect(await count()).toEqual([5, questions]);
  });
});
