import { dueSoonDays } from '@sentineldesk/contracts';
import type { Prisma, TenantDb } from '@sentineldesk/database';
import { addDays } from '../../core/dates';
import type { Place } from '../../core/place';
import { type Caller, ownerHasAccess, visibleTo } from '../projects/access';
import { withPeople } from '../tasks/repository';
import { person } from '../teams/people';

/** Their own, without those about tasks they can no longer see. Every query here starts with it. */
const mine = (organizationId: string, caller: Caller): Prisma.NotificationWhereInput => ({
  organizationId,
  recipientId: caller.id,
  task: { project: visibleTo(caller) },
});

/** Everything up to and including this one, in the order of the list. */
const upTo = ({ date, id }: Place): Prisma.NotificationWhereInput => ({
  OR: [{ createdAt: { lt: date } }, { createdAt: date, id: { lte: id } }],
});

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
    include: { actor: person, task: { include: withPeople } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take,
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

/**
 * One reminder for the owner of each unfinished task that ends soon or is late. The unique key
 * `notification_once` drops those already sent. In a fixed order, so that two processes doing
 * this at once wait for each other instead of getting stuck.
 */
export const createReminders = (db: TenantDb, organizationId: string, today: string) =>
  db.$executeRaw`
    insert into notification (id, organization_id, recipient_id, kind, task_id, ends_on)
    select gen_random_uuid(), t.organization_id, t.owner_id,
      (case when t.ends_on < ${today}::date then 'late' else 'due_soon' end)::notification_kind,
      t.id, t.ends_on
    from task t
      join project p on p.organization_id = t.organization_id and p.id = t.project_id
      join membership m on m.organization_id = t.organization_id and m.id = t.owner_id
      join "user" u on u.id = m.user_id
    where t.organization_id = ${organizationId}::uuid
      and t.status <> 'done' and p.status = 'active'
      and t.ends_on <= ${addDays(today, dueSoonDays)}::date
      and ${ownerHasAccess}
    order by t.id
    on conflict do nothing`;

/** Keeps the reminder of a task's present end date: without it, the same one would be sent again. */
export const removeOld = (db: TenantDb, organizationId: string, before: Date) =>
  db.$executeRaw`
    delete from notification n using task t
    where n.organization_id = ${organizationId}::uuid
      and t.organization_id = n.organization_id and t.id = n.task_id
      and n.created_at < ${before.toISOString()}::timestamptz
      and n.ends_on is distinct from t.ends_on`;
