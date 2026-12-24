import type { Comment } from '@sentineldesk/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { auditOf, type Person, setMember, withBrokenAudit } from '../organizations/testing';
import { createScene, type Scene } from './testing';

const h = createHarness();
let scene: Scene;
beforeEach(async () => {
  scene = await createScene(h);
});
afterAll(() => h.close());

const add = (body: string, by: Person = scene.member) =>
  by.client.call('post', `${scene.url}/comments`, { body });
const edit = (id: string, body: string, version = 1, by: Person = scene.member) =>
  by.client.call('patch', `${scene.base}/comments/${id}`, { body, version });
const remove = (id: string, by: Person = scene.member) =>
  by.client.call('delete', `${scene.base}/comments/${id}`);
const list = async (by: Person = scene.member) =>
  (await by.client.call('get', `${scene.url}/comments`)).body.comments as Comment[];
const actions = async () => (await auditOf(h, scene.org)).map((event) => event.action);
const rowOf = (id: string) => scene.inOrg((t) => t.comment.findUniqueOrThrow({ where: { id } }));

it('comes back exactly as saved, and is mine only for its author', async () => {
  const text = 'Line one\n\n  <img src=x onerror=alert(1)> **bold** \\n 🔑';
  const res = await add(text);
  const comment = {
    id: expect.any(String),
    author: { id: scene.member.membershipId, name: scene.member.user.name },
    body: text,
    createdAt: expect.stringMatching(/Z$/),
    edited: false,
    mine: true,
    version: 1,
  };
  expect(res.body).toEqual(comment);
  expect(await list()).toEqual([comment]);
  expect(await list(scene.admin)).toEqual([{ ...comment, mine: false }]);
});

it.each(['', '   ', 'x'.repeat(5_001), 'a\0b'])('refuses unusable text', async (text) => {
  expect((await add(text)).status).toBe(400);
});

it('rejects an author in the body', async () => {
  const res = await scene.member.client.call('post', `${scene.url}/comments`, {
    body: 'Hello',
    authorId: scene.admin.membershipId,
  });
  expect(res.status).toBe(400);
});

it('keeps the name of a suspended author, without saying so', async () => {
  await add('Hello', scene.colleague);
  await setMember(h, scene.org, scene.colleague, { status: 'suspended' });
  expect((await list())[0]!.author).toEqual({
    id: scene.colleague.membershipId,
    name: scene.colleague.user.name,
  });
});

it('stays closed to an author who left the project', async () => {
  const { id } = (await add('Hello')).body;
  await scene.leave(scene.member);
  expect((await edit(id, 'Changed')).status).toBe(404);
  expect((await remove(id)).status).toBe(404);
  expect((await rowOf(id)).body).toBe('Hello');
});

describe('editing', () => {
  it('changes the text, raises the version and marks it', async () => {
    const { id } = (await add('First')).body;
    expect((await edit(id, 'Second')).body).toMatchObject({
      body: 'Second',
      edited: true,
      version: 2,
    });
    const res = await edit(id, 'Third');
    expect([res.status, res.body.error.code]).toEqual([409, 'CHANGED_MEANWHILE']);
    expect((await list())[0]!.body).toBe('Second');
  });

  it('writes nothing when the text is the same', async () => {
    const { id } = (await add('First')).body;
    expect((await edit(id, 'First')).body).toMatchObject({ edited: false, version: 1 });
    expect(await actions()).toEqual(['comment.added']);
  });

  it('lets one of two parallel edits win', async () => {
    const { id } = (await add('First')).body;
    const both = await scene.allAtOnce([() => edit(id, 'One'), () => edit(id, 'Two')]);
    expect(both.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(await rowOf(id)).toMatchObject({ version: 2 });
    expect(await actions()).toEqual(['comment.added', 'comment.edited']);
  });
});

describe('deleting', () => {
  it('empties the text and keeps the place', async () => {
    const first = (await add('First')).body;
    const second = (await add('Second')).body;
    expect((await remove(first.id)).status).toBe(204);
    expect(await list()).toEqual([{ ...first, body: null, version: 2 }, second]);
    expect((await rowOf(first.id)).body).toBe('');
  });

  it('cannot be edited afterwards, and a second time changes nothing', async () => {
    const { id } = (await add('First')).body;
    await remove(id);
    for (const version of [1, 2]) {
      const res = await edit(id, 'Back again', version);
      expect([res.status, res.body.error.code]).toEqual([409, 'COMMENT_DELETED']);
    }
    expect((await remove(id)).status).toBe(204);
    expect(await rowOf(id)).toMatchObject({ body: '', version: 2 });
    expect(await actions()).toEqual(['comment.added', 'comment.deleted']);
  });

  it('wins over an edit that waits', async () => {
    const { id } = (await add('First')).body;
    const [res] = await scene.allAtOnce([() => edit(id, 'Second')], (t) =>
      t.comment.update({ where: { id }, data: { body: '', deletedAt: new Date() } }),
    );
    expect([res!.status, res!.body.error.code]).toEqual([409, 'COMMENT_DELETED']);
  });
});

it('stops when the project is archived meanwhile', async () => {
  const { id } = (await add('First')).body;
  const all = await scene.allAtOnce<{ status: number }>(
    [() => add('Late'), () => edit(id, 'Late'), () => remove(id)],
    (t) => t.project.update({ where: { id: scene.project.id }, data: { status: 'archived' } }),
  );
  expect(all.map((res) => res.status)).toEqual([409, 409, 409]);
  expect(await list()).toMatchObject([{ body: 'First', version: 1 }]);
});

it('records every change on the task, never with the text', async () => {
  const { id } = (await add('private-one')).body;
  await edit(id, 'private-two');
  await remove(id);
  const events = await auditOf(h, scene.org);
  expect(events).toHaveLength(3);
  for (const event of events)
    expect(event).toMatchObject({
      recordType: 'task',
      recordId: scene.task.id,
      actorId: scene.member.membershipId,
      changes: {},
    });
  expect(JSON.stringify(events)).not.toContain('private');
});

it('is undone when the audit event cannot be saved', async () => {
  const { id } = (await add('First')).body;
  await withBrokenAudit(`organization_id = '${scene.org.id}'`, async () => {
    expect((await add('Second')).status).toBe(500);
    expect((await edit(id, 'Changed')).status).toBe(500);
    expect((await remove(id)).status).toBe(500);
  });
  expect(await list()).toMatchObject([{ body: 'First', version: 1 }]);
});

it('pages from the oldest to the newest, in the order they were saved', async () => {
  // These wait for one that is saved first. If they took the time they arrived, they would end up
  // before it, and someone who had already read past that place would never see them.
  await scene.allAtOnce(
    ['b', 'c', 'd', 'e'].map((text) => () => add(text)),
    (t) =>
      t.comment.create({
        data: {
          organizationId: scene.org.id,
          taskId: scene.task.id,
          authorId: scene.member.membershipId,
          body: 'a',
        },
      }),
  );
  const all = await list();
  expect(all).toHaveLength(5);
  expect(all[0]!.body).toBe('a');

  const seen: string[] = [];
  let cursor: string | null = null;
  do {
    const { body } = await scene.member.client.call(
      'get',
      `${scene.url}/comments?limit=2${cursor ? `&cursor=${cursor}` : ''}`,
    );
    seen.push(...body.comments.map((comment: Comment) => comment.id));
    cursor = body.next;
  } while (cursor);
  expect(seen).toEqual(all.map((comment) => comment.id));
});
