import type { AuditEvent } from '@sentineldesk/contracts';
import { can } from '../../core/permissions';
import { type Caller, type Context, visibleTo } from '../projects/access';
import type { EventRow } from './repository';

type Named = Pick<AuditEvent['record'], 'name' | 'project'>;

/** Today's names of the records these events are about, without those the caller cannot open. */
export async function openRecords(
  c: Context,
  caller: Caller,
  rows: EventRow[],
): Promise<Map<string, Named>> {
  const { tenant } = c;
  const organizationId = c.organization.id;
  const those = (kind: string) => ({
    organizationId,
    id: { in: rows.flatMap((row) => (row.recordType === kind ? row.recordId : [])) },
  });
  const project = { select: { slug: true, name: true } } as const;

  const projects = await tenant.project.findMany({
    where: { ...those('project'), ...visibleTo(caller) },
    select: { id: true, slug: true, name: true },
  });
  const tasks = await tenant.task.findMany({
    where: { ...those('task'), project: visibleTo(caller) },
    select: { id: true, title: true, project },
  });
  const teams = await tenant.team.findMany({
    where: those('team'),
    select: { id: true, name: true },
  });
  const members = await tenant.membership.findMany({
    // The list of people hides suspended ones from members too.
    where: { ...those('member'), ...(!can(caller.role, 'member.details') && { status: 'active' }) },
    select: { id: true, user: { select: { name: true } } },
  });
  const invitations = can(caller.role, 'invitation.manage')
    ? await tenant.invitation.findMany({
        where: those('invitation'),
        select: { id: true, email: true },
      })
    : [];

  return new Map<string, Named>([
    [organizationId, { name: c.organization.name, project: null }],
    ...projects.map(({ id, ...of }) => [id, { name: of.name, project: of }] as const),
    ...tasks.map((task) => [task.id, { name: task.title, project: task.project }] as const),
    ...teams.map(({ id, name }) => [id, { name, project: null }] as const),
    ...members.map(({ id, user }) => [id, { name: user.name, project: null }] as const),
    ...invitations.map(({ id, email }) => [id, { name: email, project: null }] as const),
  ]);
}
