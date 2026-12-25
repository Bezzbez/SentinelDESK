import type { AuditEvent } from '@sentineldesk/contracts';
import { can } from '../../core/permissions';
import { type Caller, type Context, visibleTo } from '../projects/access';
import { assessmentsVisibleTo, findingsVisibleTo } from '../links/access';
import type { EventRow } from './repository';

type Named = Pick<AuditEvent['record'], 'name' | 'project' | 'number'> & {
  /** Its changes and reasons may be shown: they hold names of people and projects. */
  open: boolean;
};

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

  const findings = await tenant.finding.findMany({
    where: { ...those('finding'), ...findingsVisibleTo(caller) },
    select: { id: true, title: true, number: true },
  });
  const assessments = await tenant.assessment.findMany({
    where: { ...those('assessment'), ...assessmentsVisibleTo(caller) },
    select: { id: true, name: true },
  });
  const systems = can(caller.role, 'system.manage')
    ? await tenant.system.findMany({ where: those('system'), select: { id: true, name: true } })
    : [];

  const admin = caller.role === 'admin';
  const entry = (id: string, name: string, more: Partial<Named> = {}) =>
    [id, { name, project: null, number: null, open: admin, ...more }] as const;
  return new Map<string, Named>([
    entry(organizationId, c.organization.name),
    ...projects.map(({ id, ...of }) => entry(id, of.name, { project: of, open: true })),
    ...tasks.map((task) => entry(task.id, task.title, { project: task.project, open: true })),
    ...teams.map(({ id, name }) => entry(id, name)),
    ...members.map(({ id, user }) => entry(id, user.name)),
    ...invitations.map(({ id, email }) => entry(id, email)),
    ...findings.map(({ id, title, number }) => entry(id, title, { number, open: true })),
    ...assessments.map(({ id, name }) => entry(id, name, { open: true })),
    ...systems.map(({ id, name }) => entry(id, name, { open: true })),
  ]);
}
