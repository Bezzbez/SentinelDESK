import type {
  BodyOf,
  Member,
  Organization,
  organizations,
  QueryOf,
  ResponseOf,
  Role,
} from '@sentineldesk/contracts';
import { conflict, notAllowed, notFound, stale } from '../../core/errors';
import { directionOf } from '../../core/order';
import { fromCursor, toPage } from '../../core/paging';
import { can, type Permission } from '../../core/permissions';
import { readDate, readId } from '../../core/place';
import type { InOrganization } from '../../core/route';
import { endSessions } from '../../core/sessions';
import * as repo from './repository';
import type { MemberRow } from './repository';
import { revokeSentBy } from './revoke-invitation';

/** For the platform module, which has no repository access here. */
export { hasMembers, lockOrganization, recordEvent } from './repository';

/** A request inside one organization, without its typed input. */
export type OrganizationContext = Omit<InOrganization<unknown>, 'params' | 'query' | 'body'>;

/** Lines this change up behind others. The organization may have been suspended while waiting. */
export async function lockActive(c: OrganizationContext) {
  const organization = await repo.lockOrganization(c.tenant, c.organization.id);
  if (organization?.status !== 'active') throw notFound();
  return organization;
}

/** The caller's role was read before waiting for the lock. Someone may have changed it since. */
export async function checkCallerAgain(c: OrganizationContext, permission: Permission) {
  const caller = await repo.findMember(c.tenant, c.organization.id, c.membership.id);
  if (caller?.status !== 'active') throw notFound();
  if (!can(caller.role, permission)) throw notAllowed();
}

const presentOrganization = (o: Organization): Organization => ({
  name: o.name,
  slug: o.slug,
  timeZone: o.timeZone,
  version: o.version,
});

export async function getOrganization(c: OrganizationContext): Promise<Organization> {
  const organization = await repo.findOrganization(c.tenant, c.organization.id);
  if (!organization) throw notFound();
  return presentOrganization(organization);
}

export async function updateOrganization(
  c: OrganizationContext,
  { version, ...wanted }: BodyOf<typeof organizations.update>,
): Promise<Organization> {
  const before = await lockActive(c);
  await checkCallerAgain(c, 'organization.update');
  if (before.version !== version) throw stale();

  const changes: Record<string, { from: string; to: string }> = {};
  for (const field of ['name', 'timeZone'] as const) {
    const to = wanted[field];
    if (to !== undefined && to !== before[field]) changes[field] = { from: before[field], to };
  }
  if (!Object.keys(changes).length) return presentOrganization(before);

  const after = await repo.updateOrganization(c.tenant, before.id, wanted);
  await c.audit({
    action: 'organization.updated',
    recordType: 'organization',
    recordId: before.id,
    changes,
  });
  return presentOrganization(after);
}

const presentMember = (member: MemberRow, lastSeenAt: Date | null | undefined): Member => ({
  id: member.id,
  name: member.user.name,
  role: member.role,
  email: member.user.email,
  status: member.status,
  // Sessions are shared between organizations, and this person no longer belongs to this one.
  lastSeenAt: member.status === 'active' ? (lastSeenAt?.toISOString() ?? null) : null,
  version: member.version,
});

export async function listMembers(
  c: OrganizationContext,
  { sort, ...query }: QueryOf<typeof organizations.members>,
): Promise<ResponseOf<typeof organizations.members>> {
  const details = can(c.membership.role, 'member.details');
  if (sort === 'lastSeen' || sort === '-lastSeen') {
    if (!details) throw notAllowed("Your role doesn't show when people last signed in.");
    return listBySeen(c, sort, query);
  }
  const { cursor, limit, ...filters } = query;
  const order = repo.memberOrder(sort);
  const rows = await repo.listMembers(
    c.tenant,
    c.organization.id,
    { ...filters, details },
    limit + 1,
    order,
    order.toPlace(cursor),
  );
  const { page, next } = toPage(rows, limit, order.placeOf);
  if (!details)
    return { members: page.map(({ id, user, role }) => ({ id, name: user.name, role })), next };
  return { members: await presentMembers(c, page), next };
}

async function presentMembers(c: OrganizationContext, rows: MemberRow[]): Promise<Member[]> {
  const seen = await repo.lastSeen(
    c.tenant,
    rows.map((row) => row.userId),
  );
  return rows.map((row) => presentMember(row, seen.get(row.userId)));
}

async function listBySeen(
  c: OrganizationContext,
  sort: 'lastSeen' | '-lastSeen',
  { cursor, limit, ...filters }: Omit<QueryOf<typeof organizations.members>, 'sort'>,
): Promise<ResponseOf<typeof organizations.members>> {
  const place = fromCursor(cursor, 3);
  const rows = await repo.listMembersBySeen(
    c.tenant,
    c.organization.id,
    { ...filters, details: true },
    limit + 1,
    directionOf(sort)[1],
    place && {
      seen: place[0] ? readDate(place[0]) : null,
      name: place[1]!,
      id: readId(place[2]!),
    },
  );
  const members = await presentMembers(c, rows);
  const { page, next } = toPage(members, limit, ({ id, name, lastSeenAt }) => [
    lastSeenAt ?? '',
    name,
    id,
  ]);
  return { members: page, next };
}

async function withLastSeen(c: OrganizationContext, member: MemberRow): Promise<Member> {
  const seen = await repo.lastSeen(c.tenant, [member.userId]);
  return presentMember(member, seen.get(member.userId));
}

/** Finds the member to act on. Nobody acts on themselves here. */
async function findSomeoneElse(c: OrganizationContext, id: string): Promise<MemberRow> {
  const member = await repo.findMember(c.tenant, c.organization.id, id);
  if (!member) throw notFound();
  if (member.id === c.membership.id)
    throw notAllowed("You can't do this to yourself. Ask another admin.");
  return member;
}

export const needsAnAdmin = () =>
  conflict(
    'LAST_ADMIN',
    'An organization needs at least one active admin. Make someone else an admin first.',
  );

/** Certain only while the organization is locked. */
export const isLastAdmin = async (
  c: OrganizationContext,
  { id, role }: Pick<MemberRow, 'id' | 'role'>,
) => role === 'admin' && !(await repo.countOtherAdmins(c.tenant, c.organization.id, id));

async function keepAnAdmin(c: OrganizationContext, member: MemberRow) {
  if (member.status === 'active' && (await isLastAdmin(c, member))) throw needsAnAdmin();
}

const auditMember = (
  c: OrganizationContext,
  action: string,
  member: MemberRow,
  changes?: Record<string, { from: string; to: string }>,
) => c.audit({ action, recordType: 'member', recordId: member.id, ...(changes && { changes }) });

export async function changeRole(
  c: OrganizationContext,
  id: string,
  { role, version }: { role: Role; version: number },
): Promise<Member> {
  await lockActive(c);
  const member = await findSomeoneElse(c, id);
  // Before checking the caller again: of two admins demoting each other, the second hears why.
  if (role !== 'admin') await keepAnAdmin(c, member);
  await checkCallerAgain(c, 'member.manage');
  if (member.version !== version) throw stale();
  if (member.role === role) return withLastSeen(c, member);

  const updated = await repo.updateMember(c.tenant, c.organization.id, id, { role });
  await endSessions(c.tenant, member.userId);
  await auditMember(c, 'member.role_changed', member, { role: { from: member.role, to: role } });
  if (member.role === 'admin') await revokeSentBy(c, c.organization.id, id);
  return withLastSeen(c, updated);
}

export async function suspendMember(c: OrganizationContext, id: string): Promise<Member> {
  await lockActive(c);
  const member = await findSomeoneElse(c, id);
  await keepAnAdmin(c, member);
  await checkCallerAgain(c, 'member.manage');
  if (member.status === 'suspended') return withLastSeen(c, member);

  const updated = await repo.updateMember(c.tenant, c.organization.id, id, { status: 'suspended' });
  await endSessions(c.tenant, member.userId);
  await auditMember(c, 'member.suspended', member, { status: { from: 'active', to: 'suspended' } });
  await revokeSentBy(c, c.organization.id, id);
  return withLastSeen(c, updated);
}

export async function restoreMember(c: OrganizationContext, id: string): Promise<Member> {
  await lockActive(c);
  const member = await findSomeoneElse(c, id);
  await checkCallerAgain(c, 'member.manage');
  if (member.status === 'active') return withLastSeen(c, member);

  const updated = await repo.updateMember(c.tenant, c.organization.id, id, { status: 'active' });
  await auditMember(c, 'member.restored', member, { status: { from: 'suspended', to: 'active' } });
  return withLastSeen(c, updated);
}

export async function endMemberSessions(c: OrganizationContext, id: string): Promise<void> {
  await lockActive(c);
  const member = await findSomeoneElse(c, id);
  await checkCallerAgain(c, 'member.manage');
  if (member.status === 'suspended')
    throw conflict('MEMBER_SUSPENDED', 'This person is suspended, so they have no access to end.');
  if (!(await repo.countLiveSessions(c.tenant, member.userId))) return;

  await endSessions(c.tenant, member.userId);
  await auditMember(c, 'member.sessions_ended', member);
}
