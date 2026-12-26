import { dueSoonDays, findingDueSoonDays, type NotificationKind } from '@sentineldesk/contracts';
import type { Prisma, TenantDb } from '@sentineldesk/database';
import { addDays } from '../../core/dates';
import type { Place } from '../../core/place';
import { findingsVisibleTo, withLinks } from '../links/access';
import { type Caller, ownerHasAccess, visibleTo } from '../projects/access';
import { withPeople } from '../tasks/repository';
import { person } from '../teams/people';

/** About a finding, and only for as long as it is theirs. */
const forFindingOwner: NotificationKind[] = [
  'finding_assigned',
  'finding_due_soon',
  'finding_overdue',
];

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
      kind: { notIn: forFindingOwner },
      findingId: { not: null },
      finding: findingsVisibleTo(caller),
    },
    { kind: { in: forFindingOwner }, finding: { ownerId: caller.id } },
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
  {
    unread,
    archived,
    after,
    take,
  }: { unread: boolean; archived: boolean; after: Place | null; take: number },
) =>
  db.notification.findMany({
    where: {
      AND: [
        mine(organizationId, caller),
        { archivedAt: archived ? { not: null } : null },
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

/** What its reader did with one of their own. */
export const change = (
  db: TenantDb,
  organizationId: string,
  caller: Caller,
  id: string,
  data: Pick<Prisma.NotificationUncheckedUpdateManyInput, 'readAt' | 'archivedAt'>,
) => db.notification.updateMany({ where: { ...mine(organizationId, caller), id }, data });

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
 * One batch of reminders that have not been sent yet, tasks first. Returns how many were sent.
 * The unique keys `notification_once` and `notification_finding_once` stop a second one when two
 * processes do this at once. The fixed order lets them wait for each other instead of getting
 * stuck. It is the order in which changes lock tasks and findings (docs/data-model.md, "Locking").
 */
export async function createReminders(db: TenantDb, organizationId: string, today: string) {
  const tasks = await remindOfTasks(db, organizationId, today);
  // What is left of the batch. Usually nothing was sent, and this is the second of two short looks.
  return tasks + (await remindOfFindings(db, organizationId, today, batch - tasks));
}

/**
 * For the owner of each unfinished task that ends soon or is late. Those that need a reminder are
 * looked up first and by themselves (`materialized`): row-level security hides from PostgreSQL how
 * few there are, and in one piece it may read every task that was ever finished.
 */
const remindOfTasks = (db: TenantDb, organizationId: string, today: string) =>
  db.$executeRaw`
    with t as materialized (
      select task.*, reminder.kind from task
        cross join lateral (
          select (case when ends_on < ${today}::date then 'late' else 'due_soon' end)
            ::notification_kind as kind) reminder
      where organization_id = ${organizationId}::uuid and status <> 'done'
        and ends_on <= ${addDays(today, dueSoonDays)}::date
        and not exists (
          select 1 from notification n
          where n.organization_id = task.organization_id and n.task_id = task.id
            and n.recipient_id = task.owner_id and n.kind = reminder.kind
            and n.ends_on = task.ends_on))
    insert into notification (id, organization_id, recipient_id, kind, task_id, ends_on, created_at)
    select gen_random_uuid(), t.organization_id, t.owner_id, t.kind, t.id, t.ends_on,
      clock_timestamp()
    from t
      join project p on p.organization_id = t.organization_id and p.id = t.project_id
      join membership m on m.organization_id = t.organization_id and m.id = t.owner_id
      join "user" u on u.id = m.user_id
    where p.status = 'active' and ${ownerHasAccess}
    order by t.id
    limit ${batch}
    on conflict do nothing`;

/**
 * For the owner of each open finding that is due soon or overdue, looked up in the same way. An
 * owner always sees their finding. The project of its task does not matter: a problem does not
 * wait for a project (D43).
 */
const remindOfFindings = (db: TenantDb, organizationId: string, today: string, most: number) =>
  db.$executeRaw`
    with f as materialized (
      select finding.*, reminder.kind from finding
        cross join lateral (
          select (case when due_on < ${today}::date then 'finding_overdue'
            else 'finding_due_soon' end)::notification_kind as kind) reminder
      where organization_id = ${organizationId}::uuid and status <> 'closed'
        and due_on <= ${addDays(today, findingDueSoonDays)}::date
        and not exists (
          select 1 from notification n
          where n.organization_id = finding.organization_id and n.finding_id = finding.id
            and n.recipient_id = finding.owner_id and n.kind = reminder.kind
            and n.ends_on = finding.due_on))
    insert into notification
      (id, organization_id, recipient_id, kind, finding_id, ends_on, created_at)
    select gen_random_uuid(), f.organization_id, f.owner_id, f.kind, f.id, f.due_on,
      clock_timestamp()
    from f
      join membership m on m.organization_id = f.organization_id and m.id = f.owner_id
      join "user" u on u.id = m.user_id
    where m.status = 'active' and u.status = 'active'
    order by f.number
    limit ${most}
    on conflict do nothing`;

/**
 * One batch of old ones. Keeps the reminder of the present date of a task or finding: without it,
 * the same one would be sent again.
 */
export const removeOld = (db: TenantDb, organizationId: string, before: Date) =>
  db.$executeRaw`
    delete from notification where id in (
      select n.id from notification n
        left join task t on t.organization_id = n.organization_id and t.id = n.task_id
        left join finding f on f.organization_id = n.organization_id and f.id = n.finding_id
      where n.organization_id = ${organizationId}::uuid
        and n.created_at < ${before.toISOString()}::timestamptz
        and (n.ends_on is null or n.ends_on <> coalesce(t.ends_on, f.due_on))
      order by n.id
      limit ${batch})`;
