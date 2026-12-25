import type { BodyOf, notifications, QueryOf, ResponseOf } from '@sentineldesk/contracts';
import { notFound } from '../../core/errors';
import { toPage } from '../../core/paging';
import { placeOf, toPlace } from '../../core/place';
import { presentFindings } from '../links/present';
import { type Context, currentCaller } from '../projects/access';
import { presentTasks, today } from '../tasks/service';
import * as repo from './repository';

export async function listNotifications(
  c: Context,
  { unread, cursor, limit }: QueryOf<typeof notifications.list>,
): Promise<ResponseOf<typeof notifications.list>> {
  const after = toPlace(cursor);
  const caller = await currentCaller(c);
  const rows = await repo.list(c.tenant, c.organization.id, caller, {
    unread: unread ?? false,
    after,
    take: limit + 1,
  });
  const { page, next } = toPage(rows, limit, (row) => placeOf(row.createdAt, row.id));
  const now = await today(c);
  const tasks = await presentTasks(
    c,
    page.flatMap(({ task }) => task ?? []),
    now,
  );
  const findings = await presentFindings(
    c,
    caller,
    page.flatMap(({ finding }) => finding ?? []),
    now,
  );
  return {
    notifications: page.map((row) => ({
      id: row.id,
      kind: row.kind,
      at: row.createdAt.toISOString(),
      read: row.readAt !== null,
      actor: row.actor?.user.name ?? null,
      task: tasks.find(({ id }) => id === row.taskId) ?? null,
      finding: findings.find(({ number }) => number === row.finding?.number) ?? null,
    })),
    next,
  };
}

export async function countUnread(c: Context): Promise<ResponseOf<typeof notifications.count>> {
  const caller = await currentCaller(c);
  const newest = await repo.newestUnread(c.tenant, c.organization.id, caller);
  return {
    unread: newest ? await repo.countUnread(c.tenant, c.organization.id, caller) : 0,
    newest: newest && { id: newest.id, at: newest.createdAt.toISOString() },
  };
}

/** Someone else's, a hidden one and an unknown one all get the same answer. */
export async function markRead(c: Context, id: string): Promise<void> {
  const caller = await currentCaller(c);
  if (!(await repo.find(c.tenant, c.organization.id, caller, id))) throw notFound();
  await repo.markRead(c.tenant, c.organization.id, caller, { id });
}

export async function markAllRead(
  c: Context,
  { upTo }: BodyOf<typeof notifications.readAll>,
): Promise<void> {
  const caller = await currentCaller(c);
  const newest = await repo.find(c.tenant, c.organization.id, caller, upTo);
  if (!newest) throw notFound();
  await repo.markRead(c.tenant, c.organization.id, caller, {
    upTo: { date: newest.createdAt, id: newest.id },
  });
}
