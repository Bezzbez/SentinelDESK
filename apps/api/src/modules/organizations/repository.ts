import type { Role } from '@sentineldesk/contracts';
import {
  type AccountStatus,
  type Prisma,
  saveAuditEvent,
  type TenantDb,
} from '@sentineldesk/database';
import type { NamePlace, Place } from '../../core/place';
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

export const listMembers = (
  db: TenantDb,
  organizationId: string,
  { search, role, status, details }: MemberFilters,
  take: number,
  after: NamePlace | null,
) =>
  db.membership.findMany({
    where: {
      organizationId,
      leftAt: null,
      ...(role && { role }),
      AND: [
        // Without the details both filters still work, but never tell more than the list does.
        details ? {} : { status: 'active' },
        status ? { status } : {},
        ...wordsOf(search).map((word) => ({
          user: details
            ? { OR: [{ name: contains(word) }, { email: contains(word) }] }
            : { name: contains(word) },
        })),
        after
          ? {
              OR: [
                { user: { name: { gt: after.name } } },
                { user: { name: after.name }, id: { gt: after.id } },
              ],
            }
          : {},
      ],
    },
    include: person,
    orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }],
    take,
  });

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
  return new Map([
    ...before.map(({ id, lastSeenAt }) => [id, lastSeenAt] as const),
    ...rows.map((row) => [row.userId, row._max.lastUsedAt] as const),
  ]);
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
