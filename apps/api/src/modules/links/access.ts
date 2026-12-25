import type { Prisma } from '@sentineldesk/database';
import { notAllowed, notFound, stale } from '../../core/errors';
import { can, type Permission } from '../../core/permissions';
import {
  type Caller,
  type Context,
  currentCaller,
  holdAccess,
  visibleTo,
} from '../projects/access';
import { person } from '../teams/people';

/** docs/permissions.md: admins see every assessment, others those they take part in. */
export const assessmentsVisibleTo = ({ id, role }: Caller): Prisma.AssessmentWhereInput =>
  role === 'admin' ? {} : { participants: { some: { membershipId: id } } };

/** Participants, the owner, and everyone who sees the project whose task fixes it. */
export const findingsVisibleTo = (caller: Caller): Prisma.FindingWhereInput =>
  caller.role === 'admin'
    ? {}
    : {
        OR: [
          { ownerId: caller.id },
          { assessment: assessmentsVisibleTo(caller) },
          { task: { project: visibleTo(caller) } },
        ],
      };

export const isOpen = { status: { not: 'closed' } } as const satisfies Prisma.FindingWhereInput;

export const withLinks = {
  owner: person,
  assessment: { select: { id: true, name: true } },
  inScope: { select: { system: { select: { id: true, name: true, kind: true } } } },
  task: { include: { project: true } },
} as const satisfies Prisma.FindingInclude;

export type FindingRow = Prisma.FindingGetPayload<{ include: typeof withLinks }>;

/**
 * Locks everything a rule about a finding depends on, always in this order: organization,
 * projects, tasks, assessment, finding (docs/data-model.md, "Locking"). `also` is a task that it
 * may be linked to, and `beside` the number of a finding that it is compared with.
 */
async function lockFinding(c: Context, number: number, { also = null, beside = null }: Needs) {
  await holdAccess(c);
  const org = c.organization.id;
  const [found] = await c.tenant.$queryRaw<{ taskId: string | null; assessmentId: string }[]>`
    select task_id as "taskId", assessment_id as "assessmentId" from finding
    where organization_id = ${org}::uuid and number = ${number}`;
  if (!found) throw notFound();
  const tasks = [found.taskId, also].filter((id) => id !== null);
  await c.tenant.$queryRaw`
    select id from project
    where organization_id = ${org}::uuid and id in (
      select project_id from task
      where organization_id = ${org}::uuid and id = any(${tasks}::uuid[]))
    order by id for share`;
  await c.tenant.$queryRaw`
    select id from task
    where organization_id = ${org}::uuid and id = any(${tasks}::uuid[]) order by id for update`;
  await c.tenant.$queryRaw`
    select id from assessment
    where organization_id = ${org}::uuid and id = ${found.assessmentId}::uuid for share`;
  const numbers = [number, beside].filter((one) => one !== null);
  const locked = await c.tenant.$queryRaw<{ number: number; taskId: string | null }[]>`
    select number, task_id as "taskId" from finding
    where organization_id = ${org}::uuid and number = any(${numbers}::int[])
    order by number for update`;
  // Moved to another task while this waited. Locking that one now could end in a deadlock.
  if (locked.find((one) => one.number === number)?.taskId !== found.taskId) throw stale();
}

export interface OpenFinding {
  finding: FindingRow;
  caller: Caller;
  /** What connects the caller to it, in the current cycle where that matters. */
  is: Standing;
}
export interface Standing {
  participant: boolean;
  owner: boolean;
  /** Sees the project of the task that fixes it. False without a task. */
  seesTask: boolean;
  /** R5: the parts they had in this cycle. */
  involvedAs: ('owner' | 'task_owner' | 'sender')[];
  /** R11: recorded a retest in this cycle, whatever its result. */
  tested: boolean;
}

interface Needs {
  /** Left out when it depends on more than the role. The caller of this function then decides. */
  permission?: Permission;
  lock?: boolean;
  also?: string | null;
  beside?: number | null;
}

/** The only way to one finding: can they see it (404), then does their role allow it (403)? */
export async function openFinding(
  c: Context,
  number: number,
  needs: Needs = {},
): Promise<OpenFinding> {
  const { permission, lock } = needs;
  if (lock) await lockFinding(c, number, needs);
  const caller = await currentCaller(c);
  const organizationId = c.organization.id;
  const finding = await c.tenant.finding.findFirst({
    where: { organizationId, number, ...findingsVisibleTo(caller) },
    include: withLinks,
  });
  if (!finding) throw notFound();
  if (permission && !can(caller.role, permission)) throw notAllowed();

  const participant = await c.tenant.assessmentParticipant.findFirst({
    where: { organizationId, assessmentId: finding.assessmentId, membershipId: caller.id },
  });
  const seesTask =
    finding.task !== null &&
    (await c.tenant.project.count({
      where: { AND: [{ organizationId, id: finding.task.projectId }, visibleTo(caller)] },
    })) > 0;
  const involved = await c.tenant.findingInvolvement.findMany({
    where: {
      organizationId,
      findingId: finding.id,
      cycle: finding.cycle,
      membershipId: caller.id,
    },
    select: { role: true },
    orderBy: { role: 'asc' },
  });
  const tests = await c.tenant.retest.count({
    where: { organizationId, findingId: finding.id, cycle: finding.cycle, testerId: caller.id },
  });
  return {
    finding,
    caller,
    is: {
      participant: participant !== null,
      owner: finding.ownerId === caller.id,
      seesTask,
      involvedAs: involved.map(({ role }) => role),
      tested: tests > 0,
    },
  };
}
