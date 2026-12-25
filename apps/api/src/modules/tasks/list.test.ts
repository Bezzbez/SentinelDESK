import type { Task } from '@sentineldesk/contracts';
import pg from 'pg';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHarness } from '../../../test/harness';
import { toCursor } from '../../core/paging';
import type { Person } from '../organizations/testing';
import { createScene, type Scene } from './testing';

const h = createHarness();
let scene: Scene;
beforeEach(async () => {
  scene = await createScene(h);
});
afterEach(() => vi.useRealTimers());
afterAll(() => h.close());

const get = (query: Record<string, string> = {}, by: Person = scene.manager) =>
  by.client.call('get', `${scene.base}/tasks?${new URLSearchParams(query)}`);
const list = async (query?: Record<string, string>, by?: Person) => {
  const res = await get(query, by);
  expect(res.status).toBe(200);
  return res.body.tasks as Task[];
};
const titles = async (query?: Record<string, string>, by?: Person) =>
  (await list(query, by)).map((task) => task.title);
const add = (options: Parameters<typeof h.createTask>[3], project = scene.project) =>
  h.createTask(scene.org, project, scene.member, options);

describe('what the list shows', () => {
  it('is only tasks of projects the caller can see, with any filter', async () => {
    const hidden = await h.createProject(scene.org, scene.otherManager, [scene.otherMember]);
    // Its owner no longer sees it either.
    await add({ title: 'Hidden', endsIn: -3 }, hidden);
    await h.createTask(scene.org, hidden, scene.otherMember, { title: 'Hidden', endsIn: -3 });

    const filters: Record<string, string>[] = [
      {},
      { project: hidden.slug },
      { owner: scene.otherMember.membershipId },
      { owner: scene.member.membershipId },
      { owner: 'me' },
      { search: 'Hidden' },
      { late: 'true' },
      { unfinished: 'true' },
      { status: 'todo' },
      { priority: 'normal' },
      { project: hidden.slug, owner: scene.otherMember.membershipId, late: 'true', search: 'h' },
    ];
    for (const query of filters)
      for (const by of [scene.manager, scene.member])
        expect(await titles(query, by), JSON.stringify(query)).not.toContain('Hidden');
    const all = await list({}, scene.admin);
    expect(all.map(({ title, owner }) => [title, owner.id, owner.active]).sort()).toEqual(
      [
        ['Hidden', scene.member.membershipId, false],
        ['Hidden', scene.otherMember.membershipId, true],
        ['Sample task', scene.member.membershipId, true],
      ].sort(),
    );
    expect(await titles({}, scene.otherMember)).toEqual(['Hidden', 'Hidden']);
  });

  it('gives the same empty answer for hidden, foreign and unknown things', async () => {
    const hidden = await h.createProject(scene.org, scene.otherManager, [scene.otherMember]);
    await h.createTask(scene.org, hidden, scene.otherMember);
    const foreign = await createScene(h);
    for (const query of [
      { project: hidden.slug },
      { project: foreign.project.slug },
      { project: 'no-such-project' },
      { owner: scene.otherMember.membershipId },
      { owner: foreign.member.membershipId },
      { owner: crypto.randomUUID() },
    ] as Record<string, string>[])
      expect((await get(query, scene.member)).body).toEqual({ tasks: [], next: null });
  });

  it('loses a task as soon as the caller leaves the project', async () => {
    expect(await list({}, scene.member)).toHaveLength(1);
    await scene.leave(scene.member);
    expect(await list({ owner: 'me' }, scene.member)).toEqual([]);
  });

  it('has every field', async () => {
    expect(await list()).toEqual([
      {
        id: scene.task.id,
        project: { slug: scene.project.slug, name: scene.project.name, status: 'active' },
        title: 'Sample task',
        owner: { id: scene.member.membershipId, name: scene.member.user.name, active: true },
        status: 'todo',
        priority: 'normal',
        startsOn: scene.task.startsOn.toISOString().slice(0, 10),
        endsOn: scene.task.endsOn.toISOString().slice(0, 10),
        late: false,
        findings: { open: 0, worst: null, conflictOn: null },
        version: 1,
      },
    ]);
  });
});

describe('filters', () => {
  it('work alone and together', async () => {
    const other = await h.createProject(scene.org, scene.manager);
    await add({ title: 'Done', status: 'done', endsIn: 1 });
    await add({ title: 'Review', status: 'in_review', endsIn: 2 });
    await h.createTask(scene.org, other, scene.manager, { title: 'Other', endsIn: 3 });
    await scene.inOrg((t) =>
      t.task.updateMany({ where: { title: 'Review' }, data: { priority: 'urgent' } }),
    );

    expect(await titles()).toEqual(['Done', 'Review', 'Other', 'Sample task']);
    expect(await titles({ project: other.slug })).toEqual(['Other']);
    expect(await titles({ owner: 'me' })).toEqual(['Other']);
    expect(await titles({ owner: scene.manager.membershipId })).toEqual(['Other']);
    expect(await titles({ status: 'in_review' })).toEqual(['Review']);
    expect(await titles({ priority: 'urgent' })).toEqual(['Review']);
    expect(await titles({ unfinished: 'true' })).toEqual(['Review', 'Other', 'Sample task']);
    expect(await titles({ unfinished: 'false', late: 'false' })).toHaveLength(4);
    await scene.inOrg((t) =>
      t.project.update({ where: { id: other.id }, data: { status: 'completed' } }),
    );
    expect(await titles({ unfinished: 'true' })).toEqual(['Review', 'Sample task']);
    expect(await titles({ project: other.slug })).toEqual(['Other']);
    expect(await titles({ unfinished: 'true', status: 'done' })).toEqual([]);
    expect(await titles({ project: scene.project.slug, owner: 'me' })).toEqual([]);
  });

  it.each<Record<string, string>>([
    { status: 'late' },
    { owner: 'you' },
    { limit: '101' },
    { projectId: 'x' },
  ])('rejects %o', async (query) => expect((await get(query)).status).toBe(400));

  it('search in the title, with %, _ and \\ as ordinary characters', async () => {
    for (const title of ['100% covered', 'snake_case', 'C:\\temp', 'Åtgärd', "it's"])
      await add({ title });
    expect(await titles({ search: '%' })).toEqual(['100% covered']);
    expect(await titles({ search: '_' })).toEqual(['snake_case']);
    expect(await titles({ search: '\\' })).toEqual(['C:\\temp']);
    expect(await titles({ search: '\\t' })).toEqual(['C:\\temp']);
    expect(await titles({ search: 'e_c' })).toEqual(['snake_case']);
    expect(await titles({ search: 'eXc' })).toEqual([]);
    expect(await titles({ search: 'SNAKE' })).toEqual(['snake_case']);
    expect(await titles({ search: 'åTGÄRD' })).toEqual(['Åtgärd']);
    expect(await titles({ search: "'" })).toEqual(["it's"]);
    expect(await titles({ search: ' ' })).toHaveLength(6);
  });
});

describe('late', () => {
  it('is an unfinished task of an active project whose last day is over', async () => {
    await add({ title: 'Yesterday', endsIn: -2 });
    await add({ title: 'Finished', endsIn: -2, status: 'done' });
    const isLate = async () => (await list()).filter((task) => task.late).map((task) => task.title);
    expect(await isLate()).toEqual(['Yesterday']);
    expect(await titles({ late: 'true' })).toEqual(['Yesterday']);

    await scene.setProject('completed');
    expect(await isLate()).toEqual([]);
    expect(await titles({ late: 'true' })).toEqual([]);
  });

  it.each([
    // Half past ten in the morning in London is already the next day here...
    ['Pacific/Kiritimati', '2026-03-10T09:59:00Z', '2026-03-10T10:00:00Z', '2026-03-10'],
    // ...and still the day before here.
    ['Pacific/Pago_Pago', '2026-03-11T10:59:00Z', '2026-03-11T11:00:00Z', '2026-03-10'],
  ])('starts at midnight in %s', async (timeZone, before, after, day) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(before) });
    scene = await createScene(h);
    await scene.inOrg(async (t) => {
      await t.organization.update({ where: { id: scene.org.id }, data: { timeZone } });
      await t.task.update({
        where: { id: scene.task.id },
        data: { startsOn: new Date(day), endsOn: new Date(day) },
      });
    });
    const look = async () => [
      (await scene.manager.client.call('get', scene.url)).body.late,
      (await list())[0]!.late,
      (await list({ late: 'true' })).length,
    ];
    expect(await look()).toEqual([false, false, 0]);
    vi.setSystemTime(new Date(after));
    expect(await look()).toEqual([true, true, 1]);
  });
});

describe('pages', () => {
  it('follow the end date and then the id, without gaps or repeats', async () => {
    for (const endsIn of [3, 1, 3, 3, 2, 3]) await add({ endsIn });
    const everything = (await list()).map((task) => task.id);
    const rows = await list();
    expect(rows).toEqual([...rows].sort((a, b) => (a.endsOn + a.id < b.endsOn + b.id ? -1 : 1)));

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const { body } = await get({ limit: '2', ...(cursor && { cursor }) });
      expect(body.tasks.length).toBeLessThanOrEqual(2);
      seen.push(...body.tasks.map((task: Task) => task.id));
      cursor = body.next;
    } while (cursor);
    expect(seen).toEqual(everything);
    expect(seen).toHaveLength(7);
  });

  it('answers 400 to every cursor that is not ours', async () => {
    const id = crypto.randomUUID();
    const date = new Date().toISOString();
    for (const cursor of [
      '',
      'x',
      toCursor([]),
      toCursor([date]),
      toCursor([date, id, id]),
      toCursor([date, 'x']),
      toCursor(['x', id]),
      toCursor(['0000-01-01T00:00:00.000Z', id]),
      toCursor(['-000001-01-01T00:00:00.000Z', id]),
      toCursor(['+275760-09-13T00:00:00.000Z', id]),
      Buffer.from('{"0":"x"}').toString('base64url'),
    ])
      for (const url of [`${scene.base}/tasks`, `${scene.url}/comments`, `${scene.url}/history`]) {
        const res = await scene.manager.client.call('get', `${url}?cursor=${cursor}`);
        expect([res.status, cursor]).toEqual([400, cursor]);
      }
  });

  it('take the same number of queries, however many tasks and projects', async () => {
    const query = vi.spyOn(pg.Client.prototype, 'query');
    const count = async (limit: string) => {
      query.mockClear();
      const found = await list({ limit });
      return { found: found.length, queries: query.mock.calls.length };
    };
    for (let i = 0; i < 12; i++) {
      const project = await h.createProject(scene.org, scene.manager);
      await h.createTask(scene.org, project, scene.manager);
    }
    const [one, many] = [await count('1'), await count('100')];
    query.mockRestore();
    expect([one.found, many.found]).toEqual([1, 13]);
    expect(one.queries).toBeGreaterThan(3);
    expect(many.queries).toBe(one.queries);
  });
});
