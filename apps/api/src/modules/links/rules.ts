import {
  type FindingDetails,
  type InvolvementRole,
  needsConfirmation,
  needsEvidence,
  Severity,
} from '@sentineldesk/contracts';
import { AppError, conflict, notAllowed } from '../../core/errors';
import { can } from '../../core/permissions';
import { type Context, requireActive } from '../projects/access';
import { isOpen, type OpenFinding } from './access';

/** docs/product-spec.md, R1 to R11. Everything that spans tasks and findings is decided here. */

export const sd = (number: number) => `SD-${number}`;
const list = (numbers: number[]) => numbers.map(sd).join(', ');

// ---------- What someone may do with a finding ----------

type May = FindingDetails['may'];

/**
 * The answers for one person and one finding. The pages show buttons by it. Every change checks its
 * own conditions after locking, so that it can say which one failed, and
 * findings/permissions.test.ts compares the two.
 */
export function whatMay({ finding, caller, is }: OpenFinding, taskAlsoFixes: number): May {
  const manages = can(caller.role, 'finding.manage');
  const open = finding.status !== 'closed';
  const neverOwned = !is.owner && !is.involvedAs.includes('owner');
  const waits = finding.confirmingRetestId !== null;
  const retest = finding.status === 'retest' && !waits && mayTest({ finding, caller, is });
  const confirm = waits && refusedConfirmer({ finding, caller, is }) === null;
  const { task } = finding;
  return {
    edit: manages && open,
    relax: manages && open && neverOwned,
    lower:
      manages && open && neverOwned && (finding.severity !== 'critical' || caller.role === 'admin'),
    // Someone who cannot see the project may not take its finding away either.
    // Nothing leaves a project that has ended.
    plan: manages && open && (task === null || (is.seesTask && task.project.status === 'active')),
    advance:
      (manages || is.owner) && (finding.status === 'open' || finding.status === 'in_progress'),
    retest,
    confirm,
    finishTask:
      (confirm || (retest && !needsConfirmation(finding.severity))) &&
      can(caller.role, 'task.manage') &&
      task !== null &&
      is.seesTask &&
      task.status !== 'done' &&
      task.project.status === 'active' &&
      taskAlsoFixes === 0,
    closeWithoutFix:
      manages && open && neverOwned && (finding.severity !== 'critical' || caller.role === 'admin'),
    reopen: !open && (manages || is.participant),
    addEvidence: seesEvidence({ finding, caller, is }),
  };
}

/** Everyone who found it, fixes it or runs the project. Other project members see that it exists. */
export const seesEvidence = ({ caller, is }: OpenFinding) =>
  caller.role === 'admin' ||
  is.participant ||
  is.owner ||
  (caller.role === 'manager' && is.seesTask);

/** R5, with the owners of this moment as well, should a record of them ever be missing. */
export const involvedAs = ({ finding, caller, is }: OpenFinding): InvolvementRole | null =>
  is.owner
    ? 'owner'
    : finding.task?.ownerId === caller.id
      ? 'task_owner'
      : (is.involvedAs[0] ?? null);

const mayTest = (opened: OpenFinding) =>
  (can(opened.caller.role, 'finding.manage') || opened.is.participant) &&
  involvedAs(opened) === null;

const involvedWords: Record<InvolvementRole, string> = {
  owner: 'You owned this finding since it was last opened',
  task_owner: 'You owned the task that fixes this finding',
  sender: 'You sent this fix to retest',
};

/** R4 and R5. Asked before the status, so that someone who worked on it always gets a 403. */
export function requireTester(opened: OpenFinding) {
  const part = involvedAs(opened);
  if (part) throw notAllowed(`${involvedWords[part]}, so someone else has to retest it.`);
  if (!mayTest(opened))
    throw notAllowed('Only participants of the assessment, managers and admins can retest this.');
}

/** R11: why this person cannot be the second one, or null. */
function refusedConfirmer(opened: OpenFinding): string | null {
  if (!can(opened.caller.role, 'finding.manage'))
    return 'Only an admin or a manager can confirm that a critical finding is fixed.';
  const part = involvedAs(opened);
  if (part) return `${involvedWords[part]}, so someone else has to confirm it.`;
  return opened.is.tested ? 'You retested this fix, so someone else has to confirm it.' : null;
}

/** R11. Asked before the status, like R5. */
export function requireConfirmer(opened: OpenFinding) {
  const refused = refusedConfirmer(opened);
  if (refused) throw notAllowed(refused);
}

/** R6 */
export function requireEvidence(severity: Severity, evidenceUrl: string | null) {
  if (needsEvidence(severity) && !evidenceUrl)
    throw new AppError(
      409,
      'RETEST_NEEDS_EVIDENCE',
      `A ${severity} finding needs a link to evidence before it can close.`,
      { evidenceUrl: 'Add a link to the evidence.' },
    );
}

export const isLower = (from: Severity, to: Severity) =>
  Severity.options.indexOf(to) > Severity.options.indexOf(from);

// ---------- Involvement ----------

/** Remembers who worked on the fix. Rows are only ever added, so reassigning hides nobody (R5). */
export const involve = (
  c: Context,
  finding: { id: string; cycle: number },
  people: { id: string; role: InvolvementRole }[],
) =>
  c.tenant.findingInvolvement.createMany({
    data: people.map(({ id, role }) => ({
      organizationId: c.organization.id,
      findingId: finding.id,
      cycle: finding.cycle,
      membershipId: id,
      role,
    })),
    skipDuplicates: true,
  });

/**
 * For a finding that gets this task: everyone who ever owned it, also those who gave it away before
 * (R5). The task is locked, so its owner cannot change meanwhile.
 */
export async function involveTaskOwners(
  c: Context,
  finding: { id: string; cycle: number },
  taskId: string,
) {
  const owners = await c.tenant.taskOwnership.findMany({
    where: { organizationId: c.organization.id, taskId },
    select: { membershipId: true },
  });
  await involve(
    c,
    finding,
    owners.map(({ membershipId }) => ({ id: membershipId, role: 'task_owner' })),
  );
}

/** For a task that gets another owner. The task is locked, so none of its findings can change. */
export async function involveTaskOwner(c: Context, taskId: string, ownerId: string) {
  const findings = await c.tenant.finding.findMany({
    where: { organizationId: c.organization.id, taskId, ...isOpen },
    select: { id: true, cycle: true },
  });
  for (const finding of findings) await involve(c, finding, [{ id: ownerId, role: 'task_owner' }]);
}

// ---------- Tasks and projects wait for findings ----------

const numbersOf = async (
  c: Context,
  where: Parameters<Context['tenant']['finding']['findMany']>[0],
) =>
  (
    await c.tenant.finding.findMany({
      ...where,
      select: { number: true },
      orderBy: [{ severity: 'asc' }, { number: 'asc' }],
      take: 5,
    })
  ).map(({ number }) => number);

/** R3. Call with the task locked. */
export async function requireFindingsClosed(c: Context, taskId: string) {
  const open = await numbersOf(c, {
    where: { organizationId: c.organization.id, taskId, ...isOpen },
  });
  if (open.length)
    throw conflict(
      'TASK_HAS_OPEN_FINDINGS',
      `This task fixes ${list(open)}. It can be done once that is closed.`,
    );
}

/** R2. Call with the project locked `for update`: changes to findings share that lock. */
export async function requireFinishable(
  c: Context,
  projectId: string,
  to: 'completed' | 'archived',
) {
  const open = await numbersOf(c, {
    where: {
      organizationId: c.organization.id,
      task: { projectId },
      ...isOpen,
      ...(to === 'completed' && { severity: 'critical' }),
    },
  });
  if (!open.length) return;
  throw to === 'completed'
    ? conflict(
        'PROJECT_BLOCKED',
        `This project cannot be completed while a critical finding is open: ${list(open)}.`,
      )
    : conflict(
        'PROJECT_HAS_OPEN_FINDINGS',
        `This project cannot be archived while its findings are open: ${list(open)}.`,
      );
}

type LinkedTask = NonNullable<OpenFinding['finding']['task']>;

/** The other open findings of its task. */
export const othersOf = async (c: Context, finding: { id: string; taskId: string | null }) =>
  finding.taskId === null
    ? []
    : (
        await c.tenant.finding.findMany({
          where: {
            organizationId: c.organization.id,
            taskId: finding.taskId,
            id: { not: finding.id },
            ...isOpen,
          },
          select: { number: true },
          orderBy: { number: 'asc' },
        })
      ).map(({ number }) => number);

/**
 * R2: a project that has ended never gets a critical finding or work to do again behind its back.
 * Said without the project's name: the caller may not see that project.
 */
export function requireProjectGoesOn(task: LinkedTask | null) {
  if (task && task.project.status !== 'active')
    throw conflict(
      'PROJECT_NOT_ACTIVE',
      'The project that fixes this has ended. A manager has to reopen that project first.',
    );
}

/** R3: a finding that comes back takes its task with it. */
export async function reopenTask(c: Context, task: LinkedTask, number: number) {
  requireProjectGoesOn(task);
  if (task.status === 'done')
    await setTaskStatus(c, task, 'in_progress', `${sd(number)} was reopened.`);
}

/** R3: the step that closes the finding can finish the task too. */
export async function finishTask(c: Context, task: LinkedTask, number: number) {
  requireActive(task.project);
  await requireFindingsClosed(c, task.id);
  await setTaskStatus(c, task, 'done', `${sd(number)} passed its retest.`);
}

async function setTaskStatus(
  c: Context,
  task: LinkedTask,
  status: 'done' | 'in_progress',
  reason: string,
) {
  await c.tenant.task.update({
    where: { organizationId_id: { organizationId: c.organization.id, id: task.id } },
    data: {
      status,
      doneAt: status === 'done' ? new Date() : null,
      version: { increment: 1 },
    },
  });
  await c.audit({
    action: 'task.status_changed',
    recordType: 'task',
    recordId: task.id,
    changes: { status: { from: task.status, to: status } },
    reason,
  });
}
