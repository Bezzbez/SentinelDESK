import { dueSoonDays } from '@sentineldesk/contracts';
import type { Prisma, TenantDb } from '@sentineldesk/database';
import { addDays } from '../../core/dates';
import type { Place } from '../../core/place';
import { findingsVisibleTo, withLinks } from '../links/access';
import { type Caller, ownerHasAccess, visibleTo } from '../projects/access';
import { withPeople } from '../tasks/repository';
import { person } from '../teams/people';

/**
 * Their own, without those about tasks and findings they can no longer see, and without those that
 * concern only an owner once someone else owns it. Every query here starts with it.
 */
const mine = (organizationId: string, caller: Caller): Prisma.NotificationWhereInput => ({
  organizationId,
  recipientId: caller.id,
  OR: [
    { kind: { in: ['assigned', 'comment'] }, task: { project: visibleTo(caller) } },
    {
      kind: { in: ['due_soon', 'late'] },
      task: { project: visibleTo(caller), ownerId: caller.id },
    },
    // The id is asked for too: "every finding", which an admin sees, would match no finding at all.
    {
      kind: { not: 'finding_assigned' },
      findingId: { not: null },
      finding: findingsVisibleTo(caller),
    },
    { kind: 'finding_assigned', finding: { ownerId: caller.id } },
  ],
});

/** Everything up to and including this one, in the order of the list. */
const upTo = ({ date, id }: Place): Prisma.NotificationWhereInput => ({
  OR: [{ createdAt: { lt: date } }, { createdAt: date, id: { lte: id } }],
});

const newestFirst: Prisma.NotificationOrderByWithRelationInput[] = [
  { createdAt: 'desc' },
  { id: 'desc' },
];

export const list = (
  db: TenantDb,
  organizationId: string,
  caller: Caller,
  { unread, after, take }: { unread: boolean; after: Place | null; take: number },
) =>
  db.notification.findMany({
    where: {
      AND: [
        mine(organizationId, caller),
        unread ? { readAt: null } : {},
        after ? { ...upTo(after), NOT: { id: after.id } } : {},
      ],
    },
    include: { actor: person, task: { include: withPeople }, finding: { include: withLinks } },
    orderBy: newestFirst,
    take,
  });

export const newestUnread = (db: TenantDb, organizationId: string, caller: Caller) =>
  db.notification.findFirst({
    where: { ...mine(organizationId, caller), readAt: null },
    select: { id: true, createdAt: true },
    orderBy: newestFirst,
  });

export const countUnread = (db: TenantDb, organizationId: string, caller: Caller) =>
  db.notification.count({ where: { ...mine(organizationId, caller), readAt: null } });

export const find = (db: TenantDb, organizationId: string, caller: Caller, id: string) =>
  db.notification.findFirst({ where: { ...mine(organizationId, caller), id } });

export const markRead = (
  db: TenantDb,
  organizationId: string,
  caller: Caller,
  which: { id: string } | { upTo: Place },
) =>
  db.notification.updateMany({
    where: {
      AND: [
        mine(organizationId, caller),
        { readAt: null },
        'id' in which ? { id: which.id } : upTo(which.upTo),
      ],
    },
    data: { readAt: new Date() },
  });

export const create = (db: TenantDb, data: Prisma.NotificationUncheckedCreateInput) =>
  db.notification.create({ data });

/** Whether this person already has the same news and has not read it yet. */
export const hasUnread = async (
  db: TenantDb,
  same: Pick<
    Prisma.NotificationUncheckedCreateInput,
    'organizationId' | 'recipientId' | 'kind' | 'taskId' | 'findingId' | 'actorId'
  >,
) => (await db.notification.findFirst({ where: { ...same, readAt: null } })) !== null;

/** Rows for one transaction. Few enough to stay far below its time limit and to lock briefly. */
export const batch = 1_000;

/**
 * One reminder for the owner of each unfinished task that ends soon or is late, for one batch of
 * those that have none yet. Returns how many were sent. The unique key `notification_once` stops
 * a second one when two processes do this at once, and the fixed order lets them wait for each
 * other instead of getting stuck.
 */
export const createReminders = (db: TenantDb, organizationId: string, today: string) =>
  db.$executeRaw`
    insert into notification (id, organization_id, recipient_id, kind, task_id, ends_on, created_at)
    select gen_random_uuid(), t.organization_id, t.owner_id, reminder.kind, t.id, t.ends_on,
      clock_timestamp()
    from task t
      join project p on p.organization_id = t.organization_id and p.id = t.project_id
      join membership m on m.organization_id = t.organization_id and m.id = t.owner_id
      join "user" u on u.id = m.user_id
      cross join lateral (
        select (case when t.ends_on < ${today}::date then 'late' else 'due_soon' end)
          ::notification_kind as kind) reminder
    where t.organization_id = ${organizationId}::uuid
      and t.status <> 'done' and p.status = 'active'
      and t.ends_on <= ${addDays(today, dueSoonDays)}::date
      and ${ownerHasAccess}
      and not exists (
        select 1 from notification n
        where n.organization_id = t.organization_id and n.task_id = t.id
          and n.recipient_id = t.owner_id and n.kind = reminder.kind and n.ends_on = t.ends_on)
    order by t.id
    limit ${batch}
    on conflict do nothing`;

/**
 * One batch of old ones. Keeps the reminder of a task's present end date: without it, the same one
 * would be sent again.
 */
export const removeOld = (db: TenantDb, organizationId: string, before: Date) =>
  db.$executeRaw`
    delete from notification where id in (
      select n.id from notification n
        left join task t on t.organization_id = n.organization_id and t.id = n.task_id
      where n.organization_id = ${organizationId}::uuid
        and n.created_at < ${before.toISOString()}::timestamptz
        and (n.ends_on is null or n.ends_on <> t.ends_on)
      order by n.id
      limit ${batch})`;
