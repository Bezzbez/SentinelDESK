import { type MemberSort, type Role, roles } from '@sentineldesk/contracts';
import { type AccountStatus, Prisma, saveAuditEvent, type TenantDb } from '@sentineldesk/database';
import {
  byId,
  byRank,
  byText,
  type Column,
  type Direction,
  directionOf,
  orderOf,
} from '../../core/order';
import type { Place } from '../../core/place';
import type { AuditEntry } from '../../core/route';
import { contains, wordsOf } from '../../core/search';

const person = { user: { select: { name: true, email: true } } } as const;
const stillWaiting = { acceptedAt: null, revokedAt: null } as const;

export const findOrganization = (db: TenantDb, id: string) =>
  db.organization.findUnique({ where: { id } });

/**
 * Makes other changes to this organization wait until this transaction ends.
 * Take it before any other lock, so two requests can never wait for each other.
 */
export async function lockOrganization(db: TenantDb, id: string) {
  await db.$queryRaw`select id from organization where id = ${id}::uuid for update`;
  return findOrganization(db, id);
}

export const updateOrganization = (
  db: TenantDb,
  id: string,
  data: Prisma.OrganizationUpdateInput,
) => db.organization.update({ where: { id }, data: { ...data, version: { increment: 1 } } });

/** Remembers that someone has joined. Set once and never cleared. */
export const markActivated = (db: TenantDb, id: string) =>
  db.organization.updateMany({
    where: { id, activatedAt: null },
    data: { activatedAt: new Date() },
  });

/** Counts suspended people too: anyone who ever joined. */
export const hasMembers = async (db: TenantDb, organizationId: string) =>
  (await db.membership.count({ where: { organizationId } })) > 0;

interface MemberFilters {
  search?: string | undefined;
  role?: Role | undefined;
  status?: AccountStatus | undefined;
  /** Whether the reader may see who is suspended and what someone's email is. */
  details: boolean;
}

/** Someone who left is in no list, and only those who see the details learn who is suspended. */
export const membersVisible = (details: boolean) =>
  ({
    leftAt: null,
    ...(!details && { status: 'active' as const }),
  }) satisfies Prisma.MembershipWhereInput;

const matching = (
  organizationId: string,
  { search, role, status, details }: MemberFilters,
): Prisma.MembershipWhereInput => ({
  organizationId,
  ...(role && { role }),
  AND: [
    // Without the details both filters still work, but never tell more than the list does.
    membersVisible(details),
    status ? { status } : {},
    ...wordsOf(search).map((word) => ({
      user: details
        ? { OR: [{ name: contains(word) }, { email: contains(word) }] }
        : { name: contains(word) },
    })),
  ],
});

type InOrder = Pick<MemberRow, 'id' | 'role'> & { user: { name: string } };
type MemberColumn = Column<
  InOrder,
  Prisma.MembershipWhereInput,
  Prisma.MembershipOrderByWithRelationInput
>;
const columns: Record<'name' | 'role' | 'id', MemberColumn> = {
  name: byText(
    ({ user }) => user.name,
    (is) => ({ user: { name: is } }),
    (name) => ({ user: { name } }),
  ),
  role: byRank(
    roles,
    (member) => member.role,
    (is) => ({ role: is }),
    (role) => ({ role }),
  ),
  id: byId(
    (member) => member.id,
    (is) => ({ id: is }),
    (id) => ({ id }),
  ),
};

/** Of equal ones, the names are in order. */
export function memberOrder(sort: Exclude<MemberSort, 'lastSeen' | '-lastSeen'>) {
  const [key, direction] = directionOf(sort);
  return orderOf<InOrder, Prisma.MembershipWhereInput, Prisma.MembershipOrderByWithRelationInput>([
    [columns[key], direction],
    ...(key === 'name' ? [] : ([[columns.name, 'asc']] as [MemberColumn, 'asc'][])),
    [columns.id, 'asc'],
  ]);
}

export const listMembers = (
  db: TenantDb,
  organizationId: string,
  filters: MemberFilters,
  take: number,
  order: ReturnType<typeof memberOrder>,
  place: string[] | null,
) =>
  db.membership.findMany({
    where: { AND: [matching(organizationId, filters), order.after(place)] },
    include: person,
    orderBy: order.orderBy,
    take,
  });

/** Null for someone who never signed in, and for suspended people, whose last time is not shown. */
export interface SeenPlace {
  seen: Date | null;
  name: string;
  id: string;
}

/**
 * The same people by their last sign-in, which is worked out from their sessions, also
 * from those already removed. Those without one
 * come last, so that nobody can tell from their place when a suspended person was here.
 */
export async function listMembersBySeen(
  db: TenantDb,
  organizationId: string,
  filters: MemberFilters,
  take: number,
  direction: Direction,
  after: SeenPlace | null,
): Promise<MemberRow[]> {
  const found = await db.membership.findMany({
    where: matching(organizationId, filters),
    select: { id: true },
  });
  const [way, beyond] =
    direction === 'asc' ? [Prisma.sql`asc`, Prisma.sql`>`] : [Prisma.sql`desc`, Prisma.sql`<`];
  const seen = after?.seen ? Prisma.sql`${after.seen.toISOString()}::timestamptz` : null;
  const later = after && Prisma.sql`(u.name, m.id) > (${after.name}, ${after.id}::uuid)`;
  const rest = !after
    ? Prisma.sql`true`
    : seen
      ? Prisma.sql`(s.seen ${beyond} ${seen} or s.seen is null or (s.seen = ${seen} and ${later}))`
      : Prisma.sql`(s.seen is null and ${later})`;
  const ordered = await db.$queryRaw<{ id: string }[]>`
    select m.id from membership m
      join "user" u on u.id = m.user_id
      -- greatest() skips what is missing. The value on the person is from sessions already removed.
      cross join lateral (select case when m.status = 'active' then greatest(u.last_seen_at,
        (select max(last_used_at) from session where user_id = m.user_id)) end as seen) s
    where m.organization_id = ${organizationId}::uuid
      and m.id = any(${found.map(({ id }) => id)}::uuid[]) and ${rest}
    order by s.seen ${way} nulls last, u.name, m.id
    limit ${take}`;
  const rows = await db.membership.findMany({
    where: { organizationId, id: { in: ordered.map(({ id }) => id) } },
    include: person,
  });
  return ordered.flatMap(({ id }) => rows.find((row) => row.id === id) ?? []);
}

/** Nothing for someone who left: the organization cannot change them or bring them back. */
export const findMember = (db: TenantDb, organizationId: string, id: string) =>
  db.membership.findUnique({
    where: { organizationId_id: { organizationId, id }, leftAt: null },
    include: person,
  });
export type MemberRow = NonNullable<Awaited<ReturnType<typeof findMember>>>;

export const findMemberByEmail = (db: TenantDb, organizationId: string, email: string) =>
  db.membership.findFirst({ where: { organizationId, user: { email } } });

/** Those who can act as one: a suspended account cannot sign in. */
const activeAdmin = {
  role: 'admin',
  status: 'active',
  user: { status: 'active' },
} as const satisfies Prisma.MembershipWhereInput;

export const listAdmins = (db: TenantDb, organizationId: string) =>
  db.membership.findMany({
    where: { organizationId, ...activeAdmin },
    select: person,
    orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }],
  });

export const countOtherAdmins = (db: TenantDb, organizationId: string, id: string) =>
  db.membership.count({ where: { organizationId, id: { not: id }, ...activeAdmin } });

export const createMember = (
  db: TenantDb,
  data: { organizationId: string; userId: string; role: Role },
) => db.membership.create({ data });

export const updateMember = (
  db: TenantDb,
  organizationId: string,
  id: string,
  data: { role?: Role; status?: MemberRow['status']; leftAt?: Date | null },
) =>
  db.membership.update({
    where: { organizationId_id: { organizationId, id } },
    data: { ...data, version: { increment: 1 } },
    include: person,
  });

/**
 * Takes away every access that was given to this person, and returns from what. Who leads a project
 * that ended and who took part in a finished assessment stays, because that is their history.
 */
export async function takeOutOfEverything(
  db: TenantDb,
  organizationId: string,
  membershipId: string,
) {
  const mine = { organizationId, membershipId };
  const named = { select: { id: true, name: true } } as const;
  const inTeams = await db.teamMember.findMany({ where: mine, select: { team: named } });
  const given = { ...mine, project: { leadId: { not: membershipId } } };
  const inProjects = await db.projectMember.findMany({ where: given, select: { project: named } });
  const unfinished = { ...mine, assessment: { status: { not: 'completed' as const } } };
  const inAssessments = await db.assessmentParticipant.findMany({
    where: unfinished,
    select: { assessment: named },
  });
  await db.teamMember.deleteMany({ where: mine });
  await db.projectMember.deleteMany({ where: given });
  await db.assessmentParticipant.deleteMany({ where: unfinished });
  await db.notification.updateMany({
    where: { organizationId, recipientId: membershipId, readAt: null },
    data: { readAt: new Date() },
  });
  return {
    teams: inTeams.map(({ team }) => team),
    projects: inProjects.map(({ project }) => project),
    assessments: inAssessments.map(({ assessment }) => assessment),
  };
}

/** When each person last used any session, also one that was removed since. */
export async function lastSeen(db: TenantDb, userIds: string[]): Promise<Map<string, Date | null>> {
  const rows = await db.session.groupBy({
    by: ['userId'],
    where: { userId: { in: userIds } },
    _max: { lastUsedAt: true },
  });
  // Read second, or a session that is removed in between would be missed.
  const before = await db.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, lastSeenAt: true },
  });
  const seen = new Map(before.map(({ id, lastSeenAt }) => [id, lastSeenAt]));
  for (const { userId, _max } of rows) {
    const [kept, latest] = [seen.get(userId), _max.lastUsedAt];
    if (latest && (!kept || latest > kept)) seen.set(userId, latest);
  }
  return seen;
}

export const countLiveSessions = (db: TenantDb, userId: string) =>
  db.session.count({ where: { userId, revokedAt: null, expiresAt: { gt: new Date() } } });

export const listInvitations = (
  db: TenantDb,
  organizationId: string,
  search: string | undefined,
  take: number,
  after: Place | null,
) =>
  db.invitation.findMany({
    where: {
      organizationId,
      ...stillWaiting,
      expiresAt: { gt: new Date() },
      AND: wordsOf(search).map((word) => ({ email: contains(word) })),
      ...(after && {
        OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, id: { lt: after.id } }],
      }),
    },
    include: { invitedBy: { include: { user: { select: { name: true } } } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take,
  });

export const findInvitation = (db: TenantDb, organizationId: string, id: string) =>
  db.invitation.findFirst({ where: { organizationId, id } });
export type InvitationRow = NonNullable<Awaited<ReturnType<typeof findInvitation>>>;

/** Includes an expired one, because it still holds the place of the one open invitation. */
export const findWaitingInvitation = (db: TenantDb, organizationId: string, email: string) =>
  db.invitation.findFirst({ where: { organizationId, email, ...stillWaiting } });

export const findAllWaitingInvitations = (db: TenantDb, organizationId: string) =>
  db.invitation.findMany({ where: { organizationId, ...stillWaiting } });

export const findWaitingInvitationsFrom = (
  db: TenantDb,
  organizationId: string,
  invitedById: string,
) => db.invitation.findMany({ where: { organizationId, invitedById, ...stillWaiting } });

export const findInvitationByToken = (
  db: Pick<TenantDb, 'invitation'>,
  tokenHash: Uint8Array<ArrayBuffer>,
) => db.invitation.findUnique({ where: { tokenHash } });

export const createInvitation = (db: TenantDb, data: Prisma.InvitationUncheckedCreateInput) =>
  db.invitation.create({ data });

export const closeInvitation = (
  db: TenantDb,
  id: string,
  data: { acceptedAt: Date } | { revokedAt: Date },
) => db.invitation.update({ where: { id }, data });

/** Null when the email got an account in the meantime. */
export async function createAccount(
  db: TenantDb,
  data: { name: string; email: string; passwordHash: string },
) {
  const [user] = await db.user.createManyAndReturn({ data, skipDuplicates: true });
  return user ?? null;
}

/** For events outside a member's own request. The actor is null for the platform. */
export async function recordEvent(
  db: TenantDb,
  organizationId: string,
  actor: { id: string; name: string } | null,
  requestId: string,
  { action, recordType, recordId, changes, reason }: AuditEntry,
) {
  await saveAuditEvent(db, {
    organizationId,
    actorId: actor?.id ?? null,
    actorName: actor?.name ?? 'SentinelDesk platform',
    action,
    recordType,
    recordId,
    changes: (changes ?? {}) as Prisma.InputJsonObject,
    reason: reason ?? null,
    requestId,
  });
}
