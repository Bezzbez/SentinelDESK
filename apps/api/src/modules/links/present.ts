import type { Finding } from '@sentineldesk/contracts';
import { fromDay, toDay } from '../../core/dates';
import { type Caller, type Context, visibleTo } from '../projects/access';
import { toPerson } from '../teams/people';
import { assessmentsVisibleTo, type FindingRow } from './access';

const unique = (ids: string[]) => [...new Set(ids)];

/**
 * A finding connects an assessment with a project, and its reader may see only one of the two.
 * The other side is left out here, for every page.
 */
export async function presentFindings(
  c: Context,
  caller: Caller,
  rows: FindingRow[],
  today: string,
): Promise<Finding[]> {
  if (!rows.length) return [];
  const organizationId = c.organization.id;
  const assessments = await c.tenant.assessment.findMany({
    where: {
      AND: [
        { organizationId, id: { in: unique(rows.map((row) => row.assessmentId)) } },
        assessmentsVisibleTo(caller),
      ],
    },
    select: { id: true },
  });
  const projects = await c.tenant.project.findMany({
    where: {
      AND: [
        { organizationId, id: { in: unique(rows.flatMap((row) => row.task?.projectId ?? [])) } },
        visibleTo(caller),
      ],
    },
    select: { id: true },
  });
  const sees = new Set([...assessments, ...projects].map(({ id }) => id));

  return rows.map((row) => {
    const open = row.status !== 'closed';
    const task = row.task && sees.has(row.task.projectId) ? row.task : null;
    const working = task !== null && task.status !== 'done' && task.project.status === 'active';
    return {
      number: row.number,
      title: row.title,
      severity: row.severity,
      status: row.status,
      owner: toPerson(row.owner),
      dueOn: toDay(row.dueOn),
      overdue: open && toDay(row.dueOn) < today,
      system: row.inScope.system,
      assessment: sees.has(row.assessmentId) ? row.assessment : null,
      planned: row.taskId !== null,
      task: task && {
        id: task.id,
        title: task.title,
        status: task.status,
        startsOn: toDay(task.startsOn),
        endsOn: toDay(task.endsOn),
        late: working && task.endsOn < fromDay(today),
        project: {
          slug: task.project.slug,
          name: task.project.name,
          status: task.project.status,
        },
      },
      daysShort:
        open && working && task.endsOn > row.dueOn
          ? Math.round((task.endsOn.getTime() - row.dueOn.getTime()) / 86_400_000)
          : null,
      awaitsConfirmation: row.confirmingRetestId !== null,
      version: row.version,
    };
  });
}
