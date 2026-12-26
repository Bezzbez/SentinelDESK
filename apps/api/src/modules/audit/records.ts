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
  type These = { organizationId: string; id: { in: string[] } };
  /** Asks only for the kinds that are among the events. */
  const find = async <T>(kind: string, ask: (these: These) => Promise<T[]>): Promise<T[]> => {
    const ids = rows.flatMap((row) => (row.recordType === kind ? row.recordId : []));
    return ids.length ? ask({ organizationId, id: { in: ids } }) : [];
  };
  const project = { select: { slug: true, name: true } } as const;

  const projects = await find('project', (these) =>
    tenant.project.findMany({
      where: { ...these, ...visibleTo(caller) },
      select: { id: true, slug: true, name: true },
    }),
  );
  const tasks = await find('task', (these) =>
    tenant.task.findMany({
      where: { ...these, project: visibleTo(caller) },
      select: { id: true, title: true, project },
    }),
  );
  const teams = await find('team', (these) =>
    tenant.team.findMany({ where: these, select: { id: true, name: true } }),
  );
  const members = await find('member', (these) =>
    tenant.membership.findMany({
      // The list of people hides suspended ones from members too.
      where: { ...these, ...(!can(caller.role, 'member.details') && { status: 'active' }) },
      select: { id: true, user: { select: { name: true } } },
    }),
  );
  const invitations = can(caller.role, 'invitation.manage')
    ? await find('invitation', (these) =>
        tenant.invitation.findMany({ where: these, select: { id: true, email: true } }),
      )
    : [];

  const findings = await find('finding', (these) =>
    tenant.finding.findMany({
      where: { ...these, ...findingsVisibleTo(caller) },
      select: { id: true, title: true, number: true },
    }),
  );
  const assessments = await find('assessment', (these) =>
    tenant.assessment.findMany({
      where: { ...these, ...assessmentsVisibleTo(caller) },
      select: { id: true, name: true },
    }),
  );
  const systems = can(caller.role, 'system.manage')
    ? await find('system', (these) =>
        tenant.system.findMany({ where: these, select: { id: true, name: true } }),
      )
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
