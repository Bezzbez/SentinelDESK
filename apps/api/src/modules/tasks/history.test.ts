import type { HistoryEvent } from '@sentineldesk/contracts';
import type { Prisma } from '@sentineldesk/database';
import { afterAll, beforeEach, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import type { Person } from '../organizations/testing';
import { createScene, type Scene } from './testing';

const h = createHarness();
let scene: Scene;
beforeEach(async () => {
  scene = await createScene(h);
});
afterAll(() => h.close());

const history = async (query = '', by: Person = scene.colleague) => {
  const res = await by.client.call('get', `${scene.url}/history${query}`);
  expect(res.status).toBe(200);
  return res.body as { events: HistoryEvent[]; next: string | null };
};
/** Written by the owner of the database, because the API's user cannot choose the time of an event. */
const record = (changes: Prisma.InputJsonValue, data = {}) =>
  h.ownerDb.forOrganization(scene.org.id, (t) =>
    t.auditEvent.create({
      data: {
        organizationId: scene.org.id,
        actorName: 'SentinelDesk platform',
        action: 'task.other',
        recordType: 'task',
        recordId: scene.task.id,
        requestId: 'test',
        changes,
        ...data,
      },
    }),
  );

it('tells what happened to the task and its comments, newest first', async () => {
  const { manager, member } = scene;
  await manager.client.call('patch', scene.url, {
    priority: 'high',
    description: 'Private',
    version: 1,
  });
  await member.client.call('post', `${scene.url}/status`, { status: 'in_progress', version: 2 });
  await member.client.call('post', `${scene.url}/comments`, { body: 'Private' });
  const { events, next } = await history();
  const common = { id: expect.any(String), at: expect.stringMatching(/Z$/) };
  expect(events).toEqual([
    {
      ...common,
      actor: member.user.name,
      actorNow: null,
      action: 'comment.added',
      changes: {},
      reason: null,
    },
    {
      ...common,
      actor: member.user.name,
      actorNow: null,
      action: 'task.status_changed',
      changes: { status: { from: 'todo', to: 'in_progress' } },
      reason: null,
    },
    {
      ...common,
      actor: manager.user.name,
      actorNow: null,
      action: 'task.updated',
      changes: { priority: { from: 'normal', to: 'high' }, description: { from: null, to: null } },
      reason: null,
    },
  ]);
  expect(next).toBeNull();
});

it('shows only this task', async () => {
  const other = await h.createTask(scene.org, scene.project, scene.member);
  await record({}, { recordId: other.id });
  await record({}, { recordType: 'project' });
  expect((await history()).events).toEqual([]);
});

it('keeps the readable part of events of another shape', async () => {
  const good = { from: null, to: 'x' };
  for (const changes of [
    { good, count: { from: 1, to: 2 }, list: ['x'], text: 'x', nothing: null, half: { from: 'x' } },
    { good: { ...good, extra: 'x' } },
    { good, ['__proto__']: good },
    ['x', good],
    'text',
    7,
    true,
  ])
    await record(JSON.parse(JSON.stringify(changes)));
  const { events } = await history();
  expect(events).toHaveLength(7);
  expect(events.at(-1)!.changes).toEqual({ good });
});

it('pages without gaps or repeats, also for events of the same moment', async () => {
  const at = new Date();
  for (let i = 0; i < 5; i++) await record({}, { at });
  await record({}, { at: new Date(at.getTime() - 1_000) });
  const all = (await history()).events.map((event) => event.id);
  expect(all).toHaveLength(6);
  const seen: string[] = [];
  let query = '?limit=2';
  for (;;) {
    const { events, next } = await history(query);
    seen.push(...events.map((event) => event.id));
    if (!next) break;
    query = `?limit=2&cursor=${next}`;
  }
  expect(seen).toEqual(all);
});
