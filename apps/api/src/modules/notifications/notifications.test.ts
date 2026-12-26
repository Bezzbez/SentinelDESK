import type { Notification } from '@sentineldesk/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { sessionRules } from '../../core/sessions';
import { type Person, setMember } from '../organizations/testing';
import { createScene, type Scene } from '../tasks/testing';

const h = createHarness();
let scene: Scene;
beforeEach(async () => {
  scene = await createScene(h);
});
afterAll(() => h.close());

const url = (rest = '') => `${scene.base}/notifications${rest}`;
const list = async (by: Person, query = '') => {
  const res = await by.client.call('get', url(query));
  expect(res.status).toBe(200);
  return res.body.notifications as Notification[];
};
const unread = async (by: Person) => {
  const res = await by.client.call('get', url('/unread'));
  expect(res.status).toBe(200);
  return res.body.unread as number;
};
const assign = (owner: Person, by: Person = scene.manager, title = 'New work') =>
  by.client.call('post', `${scene.base}/projects/${scene.project.slug}/tasks`, {
    title,
    ownerId: owner.membershipId,
    startsOn: '2026-01-01',
    endsOn: '2099-01-01',
  });
const comment = (by: Person) =>
  by.client.call('post', `${scene.url}/comments`, { body: 'Secret words' });
const edit = async (body: object) =>
  scene.manager.client.call('patch', scene.url, {
    ...body,
    version: (await scene.taskNow()).version,
  });

describe('someone hears about', () => {
  it('a new task, and it has every field', async () => {
    const created = await assign(scene.member);
    expect(created.status).toBe(200);
    const [notice, ...rest] = await list(scene.member);
    expect(rest).toEqual([]);
    expect(notice).toMatchObject({
      kind: 'assigned',
      read: false,
      actor: scene.manager.user.name,
      task: { id: created.body.id, title: 'New work', late: false },
    });
    expect(await unread(scene.member)).toBe(1);
    expect(await unread(scene.manager)).toBe(0);
  });

  it('a task that becomes theirs, but not other changes to it', async () => {
    expect((await edit({ title: 'Another title' })).status).toBe(200);
    expect(await list(scene.member)).toEqual([]);
    expect((await edit({ ownerId: scene.colleague.membershipId })).status).toBe(200);
    expect(await list(scene.member)).toEqual([]);
    expect(await list(scene.colleague)).toMatchObject([{ kind: 'assigned' }]);
  });

  it('comments on their task, without the text', async () => {
    expect((await comment(scene.colleague)).status).toBe(200);
    const res = await scene.member.client.call('get', url());
    expect(res.body.notifications).toMatchObject([
      { kind: 'comment', actor: scene.colleague.user.name },
    ]);
    expect(JSON.stringify(res.body)).not.toContain('Secret');
  });

  it('which unread one is the newest, for a list that is already open', async () => {
    const newest = async () =>
      (await scene.member.client.call('get', url('/unread'))).body.newest as unknown;
    expect(await newest()).toBeNull();
    await comment(scene.colleague);
    await comment(scene.manager);
    const [last, first] = await list(scene.member);
    expect(await newest()).toEqual({ id: last!.id, at: last!.at });
    await scene.member.client.call('post', url(`/${last!.id}/read`));
    expect(await newest()).toEqual({ id: first!.id, at: first!.at });
  });

  it('ten comments once, until that is read', async () => {
    for (let i = 0; i < 10; i++) expect((await comment(scene.colleague)).status).toBe(200);
    await comment(scene.manager);
    const [other, first, ...rest] = await list(scene.member);
    expect([other!.actor, first!.actor]).toEqual([
      scene.manager.user.name,
      scene.colleague.user.name,
    ]);
    expect(rest).toEqual([]);
    await scene.member.client.call('post', url(`/${first!.id}/read`));
    await comment(scene.colleague);
    expect(await unread(scene.member)).toBe(2);
  });

  it('reminders only for as long as the task is theirs', async () => {
    const organizationId = scene.org.id;
    await scene.inOrg((t) =>
      t.notification.create({
        data: {
          organizationId,
          recipientId: scene.member.membershipId,
          kind: 'late',
          taskId: scene.task.id,
          endsOn: scene.task.endsOn,
        },
      }),
    );
    expect(await list(scene.member)).toMatchObject([{ kind: 'late', actor: null }]);
    expect((await edit({ ownerId: scene.colleague.membershipId })).status).toBe(200);
    expect(await list(scene.member)).toEqual([]);
    expect(await unread(scene.member)).toBe(0);
  });

  it('nothing they did themself', async () => {
    await assign(scene.manager);
    await comment(scene.member);
    expect(await list(scene.manager)).toEqual([]);
    expect(await list(scene.member)).toEqual([]);
  });

  it('nothing that was refused', async () => {
    expect((await assign(scene.member, scene.colleague)).status).toBe(403);
    expect((await edit({ ownerId: scene.otherMember.membershipId })).status).toBe(400);
    expect(await scene.inOrg((t) => t.notification.count())).toBe(0);
  });
});

describe('a task its reader can no longer open', () => {
  it('is left out of the list and the number, and cannot be marked', async () => {
    await comment(scene.colleague);
    const [notice] = await list(scene.member);
    await scene.leave(scene.member);

    const res = await scene.member.client.call('get', url());
    expect(res.body).toEqual({ notifications: [], next: null });
    expect(await unread(scene.member)).toBe(0);
    for (const [path, body] of [
      [`/${notice!.id}/read`, undefined],
      ['/read', { upTo: notice!.id }],
    ] as const)
      expect((await scene.member.client.call('post', url(path), body)).status).toBe(404);
    expect(await scene.inOrg((t) => t.notification.count({ where: { readAt: null } }))).toBe(1);
  });

  it('is left out for an admin too when a reminder is about a task that they gave away', async () => {
    await scene.inOrg(async (t) => {
      await t.notification.create({
        data: {
          organizationId: scene.org.id,
          recipientId: scene.admin.membershipId,
          kind: 'late',
          endsOn: scene.task.endsOn,
          taskId: scene.task.id,
        },
      });
    });
    expect(await unread(scene.admin)).toBe(0);
    expect(await list(scene.admin)).toEqual([]);
  });

  it('is also left out for someone who was an admin', async () => {
    await assign(scene.admin);
    expect(await unread(scene.admin)).toBe(1);
    await setMember(h, scene.org, scene.admin, { role: 'member' });
    expect(await unread(scene.admin)).toBe(0);
    expect(await list(scene.admin)).toEqual([]);
  });
});

describe('reading', () => {
  it('one marks only that one, and twice is fine', async () => {
    await comment(scene.colleague);
    await comment(scene.manager);
    const [newest, older] = await list(scene.member);
    for (let i = 0; i < 2; i++)
      expect((await scene.member.client.call('post', url(`/${newest!.id}/read`))).status).toBe(204);
    expect(await unread(scene.member)).toBe(1);
    expect((await list(scene.member, '?unread=true')).map(({ id }) => id)).toEqual([older!.id]);
    expect((await list(scene.member)).map(({ read }) => read)).toEqual([true, false]);
  });

  it('all stops at the newest one on the screen', async () => {
    await comment(scene.colleague);
    await comment(scene.manager);
    const [shown] = await list(scene.member);
    await comment(scene.admin);
    const res = await scene.member.client.call('post', url('/read'), { upTo: shown!.id });
    expect(res.status).toBe(204);
    expect((await list(scene.member)).map(({ read }) => read)).toEqual([false, true, true]);
  });

  it("never touches someone else's, not even for an admin", async () => {
    await comment(scene.colleague);
    await assign(scene.colleague);
    const [notice] = await list(scene.member);
    for (const by of [scene.admin, scene.manager, scene.colleague]) {
      expect((await by.client.call('post', url(`/${notice!.id}/read`))).status).toBe(404);
      expect((await by.client.call('post', url('/read'), { upTo: notice!.id })).status).toBe(404);
      expect((await list(by)).map(({ id }) => id)).not.toContain(notice!.id);
    }
    expect(await unread(scene.member)).toBe(1);
    expect(await unread(scene.colleague)).toBe(1);
  });

  it('comes in pages', async () => {
    for (let i = 0; i < 5; i++) await assign(scene.member);
    const first = await scene.member.client.call('get', url('?limit=3'));
    const second = await scene.member.client.call('get', url(`?limit=3&cursor=${first.body.next}`));
    const ids = [...first.body.notifications, ...second.body.notifications].map(
      ({ id }: Notification) => id,
    );
    expect(new Set(ids).size).toBe(5);
    expect(second.body.next).toBeNull();
  });
});

describe('putting away', () => {
  const act = async (by: Person, id: string, what: string) =>
    (await by.client.call('post', url(`/${id}/${what}`))).status;

  it('takes it out of the list and the number, and it can come back', async () => {
    await comment(scene.colleague);
    await comment(scene.manager);
    const [newest, older] = await list(scene.member);
    for (let i = 0; i < 2; i++) expect(await act(scene.member, newest!.id, 'archive')).toBe(204);
    expect(await unread(scene.member)).toBe(1);
    expect((await list(scene.member)).map(({ id }) => id)).toEqual([older!.id]);
    expect(await list(scene.member, '?unread=true')).toHaveLength(1);
    expect(await list(scene.member, '?archived=true')).toMatchObject([
      { id: newest!.id, read: true, archived: true },
    ]);

    expect(await act(scene.member, newest!.id, 'restore')).toBe(204);
    expect(await list(scene.member, '?archived=true')).toEqual([]);
    expect(await list(scene.member)).toMatchObject([
      { id: newest!.id, read: true, archived: false },
      { id: older!.id, read: false },
    ]);
  });

  it('is undone by marking it as unread', async () => {
    await comment(scene.colleague);
    const [notice] = await list(scene.member);
    await act(scene.member, notice!.id, 'archive');
    expect(await act(scene.member, notice!.id, 'unread')).toBe(204);
    expect(await unread(scene.member)).toBe(1);
    expect(await list(scene.member)).toMatchObject([{ read: false, archived: false }]);
  });

  it.each(['unread', 'archive', 'restore'])('"%s" is refused for anyone else', async (what) => {
    await comment(scene.colleague);
    const [notice] = await list(scene.member);
    for (const by of [scene.admin, scene.manager, scene.colleague])
      expect(await act(by, notice!.id, what)).toBe(404);
    await scene.leave(scene.member);
    expect(await act(scene.member, notice!.id, what)).toBe(404);
    expect(
      await scene.inOrg((t) => t.notification.count({ where: { readAt: null, archivedAt: null } })),
    ).toBe(1);
  });

  it('is never unread in the database', async () => {
    await comment(scene.colleague);
    await expect(
      scene.inOrg((t) => t.notification.updateMany({ data: { archivedAt: new Date() } })),
    ).rejects.toThrow();
  });
});

describe('asking for the number', () => {
  const session = () =>
    h.db.accounts.session.findFirstOrThrow({ where: { userId: scene.member.user.id } });
  const lastUsed = (ago: number) =>
    h.db.accounts.session.updateMany({
      where: { userId: scene.member.user.id },
      data: { lastUsedAt: new Date(Date.now() - ago) },
    });

  it('does not count as using the session, while everything else does', async () => {
    await lastUsed(sessionRules.idle - 60_000);
    const before = (await session()).lastUsedAt;
    await unread(scene.member);
    expect((await session()).lastUsedAt).toEqual(before);
    await list(scene.member);
    expect((await session()).lastUsedAt.getTime()).toBeGreaterThan(before.getTime());
  });

  it('stops working when the session is over', async () => {
    await lastUsed(sessionRules.idle + 1_000);
    expect((await scene.member.client.call('get', url('/unread'))).status).toBe(401);
  });
});
