import {
  type BodyOf,
  type FindingDetails,
  type findings,
  FindingNumber,
  mostEvidence,
  mostEvidenceTogether,
  mostFailedRetests,
  mostFindings,
  needsConfirmation,
  type QueryOf,
  type ResponseOf,
} from '@sentineldesk/contracts';
import { addDays, fromDay, toDay } from '../../core/dates';
import { conflict, invalid, notAllowed, notFound, stale } from '../../core/errors';
import { fromCursor, toPage } from '../../core/paging';
import { can } from '../../core/permissions';
import { placeOf, toPlace } from '../../core/place';
import { presentEvents } from '../audit/present';
import {
  type Context,
  currentCaller,
  holdAccess,
  openTask,
  requireActive,
  visibleTo,
} from '../projects/access';
import { listEvents } from '../tasks/repository';
import { createTask, today } from '../tasks/service';
import { type Changes, findPeople, replaced, toPerson } from '../teams/people';
import {
  assessmentsVisibleTo,
  findingsVisibleTo,
  openFinding,
  type OpenFinding,
} from '../links/access';
import { presentFindings } from '../links/present';
import {
  finishTask,
  involve,
  involveTaskOwners,
  isLower,
  reopenTask,
  requireConfirmer,
  requireEvidence,
  requireProjectGoesOn,
  requireTester,
  seesEvidence,
} from '../links/rules';
import { notifyConfirmers, notifyFinding, notifyTesters } from './notices';
import { presentDetails } from './present';
import * as repo from './repository';

const wrongField = (field: string, message: string) =>
  invalid('Check the highlighted fields.', { [field]: message });

const auditFinding = (
  c: Context,
  action: string,
  id: string,
  changes: Changes = {},
  reason?: string,
) => c.audit({ action, recordType: 'finding', recordId: id, changes, ...(reason && { reason }) });

/** Read again after a change, because what the caller may do has changed too. */
async function details(c: Context, number: number): Promise<FindingDetails> {
  const opened = await openFinding(c, number);
  return presentDetails(
    c,
    opened,
    await repo.findFull(c.tenant, c.organization.id, opened.finding.id),
  );
}

const requireVersion = ({ finding }: OpenFinding, version: number) => {
  if (finding.version !== version) throw stale();
};
const requireOpen = ({ finding }: OpenFinding) => {
  if (finding.status === 'closed')
    throw conflict('FINDING_CLOSED', 'This finding is closed. Reopen it before changing it.');
};

// ---------- Reading ----------

export async function listFindings(
  c: Context,
  { cursor, limit, owner, ...filters }: QueryOf<typeof findings.list>,
): Promise<ResponseOf<typeof findings.list>> {
  const caller = await currentCaller(c);
  let after: repo.Place | null = null;
  const values = fromCursor(cursor, 1);
  if (values) {
    const { data: number } = FindingNumber.safeParse(values[0]);
    // One the caller cannot see gets the same answer: its place would tell its severity.
    after =
      number === undefined
        ? null
        : await c.tenant.finding.findFirst({
            where: { organizationId: c.organization.id, number, ...findingsVisibleTo(caller) },
            select: { severity: true, dueOn: true, number: true },
          });
    if (!after) throw invalid('This page link is not valid. Start again from the first page.');
  }
  const rows = await repo.listFindings(
    c.tenant,
    c.organization.id,
    caller,
    { ...filters, ownerId: owner === 'me' ? caller.id : owner },
    limit + 1,
    after,
  );
  const { page, next } = toPage(rows, limit, (row) => [String(row.number)]);
  return { findings: await presentFindings(c, caller, page, await today(c)), next };
}

export async function countNumbers(c: Context): Promise<ResponseOf<typeof findings.numbers>> {
  const caller = await currentCaller(c);
  const count = (filters: repo.FindingFilters) =>
    repo.countBySeverity(c.tenant, c.organization.id, caller, filters);
  const open = await count({ open: true });
  const total = await count({});
  const of = (severity: keyof typeof open) => ({ open: open[severity], total: total[severity] });
  return { critical: of('critical'), high: of('high'), medium: of('medium'), low: of('low') };
}

export const getFinding = details;

export async function listHistory(
  c: Context,
  number: number,
  { cursor, limit }: QueryOf<typeof findings.history>,
): Promise<ResponseOf<typeof findings.history>> {
  const { finding, caller } = await openFinding(c, number);
  const rows = await listEvents(
    c.tenant,
    c.organization.id,
    'finding',
    finding.id,
    toPlace(cursor),
    limit + 1,
  );
  const { page, next } = toPage(rows, limit, (row) => placeOf(row.at, row.id));
  return { events: await presentEvents(c, caller, page), next };
}

// ---------- Changing ----------

export async function createFinding(
  c: Context,
  assessmentId: string,
  { ownerId, systemId, dueOn, ...body }: BodyOf<typeof findings.create>,
): Promise<FindingDetails> {
  await holdAccess(c);
  const organizationId = c.organization.id;
  await c.tenant.$queryRaw`
    select id from assessment
    where organization_id = ${organizationId}::uuid and id = ${assessmentId}::uuid for share`;
  const caller = await currentCaller(c);
  // Everyone who sees an assessment takes part in it or is an admin, and both may add findings.
  const assessment = await c.tenant.assessment.findFirst({
    where: { organizationId, id: assessmentId, ...assessmentsVisibleTo(caller) },
    include: { systems: { include: { system: true } } },
  });
  if (!assessment) throw notFound();
  if (assessment.status !== 'active')
    throw conflict('ASSESSMENT_NOT_ACTIVE', 'Findings can be added only while it is active.');
  const system = assessment.systems.find((row) => row.systemId === systemId)?.system;
  if (!system) throw wrongField('systemId', 'Choose a system that this assessment covers.');
  const [owner] = await findPeople(c, 'ownerId', [ownerId]);

  // Counted after the number is taken: that lock makes others who add one wait.
  const number = await repo.newNumber(c.tenant, organizationId);
  const existing = await c.tenant.finding.count({ where: { organizationId, assessmentId } });
  if (existing >= mostFindings)
    throw conflict(
      'TOO_MANY_FINDINGS',
      `An assessment holds at most ${mostFindings} findings. Start another one.`,
    );
  const finding = await c.tenant.finding.create({
    data: {
      ...body,
      organizationId,
      number,
      assessmentId,
      systemId,
      ownerId: owner!.id,
      dueOn: fromDay(dueOn),
    },
  });
  await involve(c, finding, [{ id: owner!.id, role: 'owner' }]);
  await auditFinding(c, 'finding.created', finding.id, {
    title: { from: null, to: body.title },
    severity: { from: null, to: body.severity },
    system: replaced([], [system]),
    owner: replaced([], [owner!]),
    dueOn: { from: null, to: dueOn },
  });
  await notifyFinding(c, owner!.id, 'finding_assigned', finding.id);
  return details(c, number);
}

export async function updateFinding(
  c: Context,
  number: number,
  { version, reason, ...wanted }: BodyOf<typeof findings.update>,
): Promise<FindingDetails> {
  const opened = await openFinding(c, number, { permission: 'finding.manage', lock: true });
  const { finding } = opened;

  const now = {
    title: finding.title,
    asvsRef: finding.asvsRef,
    severity: finding.severity,
    dueOn: toDay(finding.dueOn),
  };
  // R10. Asked first, so that an owner gets the same answer whatever else is wrong.
  const relaxed = [
    wanted.severity !== undefined && isLower(now.severity, wanted.severity) && 'severity',
    wanted.dueOn !== undefined && wanted.dueOn > now.dueOn && 'dueOn',
  ].filter((field) => field !== false);
  if (relaxed.length && (opened.is.owner || opened.is.involvedAs.includes('owner')))
    throw notAllowed(
      'You owned this finding since it was last opened, so someone else has to lower its severity or extend its due date.',
    );
  // Otherwise a manager could lower it first, and then close it as only an admin may (D37).
  if (relaxed.includes('severity') && now.severity === 'critical' && opened.caller.role !== 'admin')
    throw notAllowed('Only an admin can lower a finding from Critical.');
  requireVersion(opened, version);
  requireOpen(opened);
  if (relaxed.length && !reason)
    throw wrongField('reason', 'Say why the severity is lowered or the due date is extended.');
  if (wanted.severity === 'critical' && finding.severity !== 'critical')
    requireProjectGoesOn(finding.task);

  const changes: Changes = {};
  for (const field of ['title', 'asvsRef', 'severity', 'dueOn'] as const) {
    const to = wanted[field];
    if (to !== undefined && to !== now[field])
      changes[field] = { from: now[field] || null, to: to || null };
  }
  // The history says that these changed, not what they said.
  for (const field of ['description', 'fix'] as const)
    if (wanted[field] !== undefined && wanted[field] !== finding[field])
      changes[field] = { from: null, to: null };
  const [owner] =
    wanted.ownerId !== undefined && wanted.ownerId !== finding.ownerId
      ? await findPeople(c, 'ownerId', [wanted.ownerId])
      : [];
  if (owner) changes.owner = replaced([toPerson(finding.owner)], [owner]);
  if (!Object.keys(changes).length) return details(c, number);

  await repo.updateFinding(c.tenant, c.organization.id, finding.id, {
    ...wanted,
    dueOn: wanted.dueOn && fromDay(wanted.dueOn),
  });
  if (owner) await involve(c, finding, [{ id: owner.id, role: 'owner' }]);
  await auditFinding(c, 'finding.updated', finding.id, changes, reason);
  if (owner) await notifyFinding(c, owner.id, 'finding_assigned', finding.id);
  // A manager who saw it only as its owner may have just given it away. Until the transaction
  // ends they still see what they saw when they asked.
  return presentDetails(
    c,
    { ...opened, finding: await reread(c, finding.id) },
    await repo.findFull(c.tenant, c.organization.id, finding.id),
  );
}

const reread = async (c: Context, id: string) => repo.findFull(c.tenant, c.organization.id, id);

type Task = NonNullable<OpenFinding['finding']['task']>;
const taskNames = (task: Task | null) => (task ? [{ id: task.id, name: task.title }] : []);

/** R1 and R10. Only here does a finding get, change or lose its task. */
async function setTask(
  c: Context,
  opened: OpenFinding,
  to: Task | null,
  reason?: string,
): Promise<void> {
  const { finding } = opened;
  await repo.updateFinding(c.tenant, c.organization.id, finding.id, {
    taskId: to?.id ?? null,
    taskEndsOn: to?.endsOn ?? null,
  });
  if (to) await involveTaskOwners(c, finding, to.id);
  await auditFinding(
    c,
    !finding.task ? 'finding.planned' : to ? 'finding.moved' : 'finding.unplanned',
    finding.id,
    { task: replaced(taskNames(finding.task), taskNames(to)) },
    reason,
  );
}

const planTwice = () =>
  conflict(
    'ALREADY_PLANNED',
    'A task already fixes this finding. Move it to another task instead.',
  );

export async function planFix(
  c: Context,
  number: number,
  { version, project, ...task }: BodyOf<typeof findings.plan>,
): Promise<FindingDetails> {
  // Looked at before the task is made, so that a hidden finding is what fails first.
  const before = await openFinding(c, number, { permission: 'finding.manage' });
  requireVersion(before, version);
  requireOpen(before);
  if (before.finding.taskId) throw planTwice();
  const { id } = await createTask(c, project, { ...task, description: '' });

  const opened = await openFinding(c, number, {
    permission: 'finding.manage',
    lock: true,
    also: id,
  });
  requireVersion(opened, version);
  requireOpen(opened);
  if (opened.finding.taskId) throw planTwice();
  const { task: created } = await openTask(c, id, { permission: 'task.manage' });
  await setTask(c, opened, { ...created });
  return details(c, number);
}

export async function linkTask(
  c: Context,
  number: number,
  { version, taskId, reason }: BodyOf<typeof findings.link>,
): Promise<FindingDetails> {
  const opened = await openFinding(c, number, {
    permission: 'finding.manage',
    lock: true,
    also: taskId,
  });
  const { finding } = opened;
  if (finding.taskId && !opened.is.seesTask)
    throw notAllowed('A project you cannot see plans this fix. Ask an admin to move it.');
  requireVersion(opened, version);
  requireOpen(opened);
  if (taskId === finding.taskId) return details(c, number);
  requireProjectGoesOn(finding.task);
  if (!taskId && finding.severity === 'critical')
    throw conflict(
      'CRITICAL_NEEDS_TASK',
      'An open critical finding keeps its task. Move it to another task instead.',
    );
  if (finding.taskId && !reason)
    throw wrongField('reason', 'Say why the fix is planned elsewhere.');

  const to = taskId
    ? await c.tenant.task.findFirst({
        where: {
          organizationId: c.organization.id,
          id: taskId,
          project: visibleTo(opened.caller),
        },
        include: { project: true },
      })
    : null;
  // The same answer for a hidden task and for none at all.
  if (taskId && !to) throw wrongField('taskId', 'Choose a task in a project you can see.');
  if (to) {
    requireActive(to.project);
    if (to.status === 'done')
      throw conflict('TASK_DONE', 'This task is done. Choose one that is still open.');
  }
  await setTask(c, opened, to, reason);
  return presentDetails(
    c,
    // Taking it out of a project can hide it from the person who did it.
    {
      ...opened,
      finding: await reread(c, finding.id),
      is: { ...opened.is, seesTask: Boolean(to) },
    },
    await reread(c, finding.id),
  );
}

export async function advance(
  c: Context,
  number: number,
  { status, version }: BodyOf<typeof findings.advance>,
): Promise<FindingDetails> {
  const opened = await openFinding(c, number, { lock: true });
  const { finding, caller, is } = opened;
  if (!can(caller.role, 'finding.manage') && !is.owner)
    throw notAllowed('Only its owner or a manager can move this finding forward.');
  requireVersion(opened, version);
  const next = { open: 'in_progress', in_progress: 'retest', retest: null, closed: null } as const;
  if (next[finding.status] !== status)
    throw conflict(
      'WRONG_STATUS_STEP',
      finding.status === 'retest'
        ? 'This fix is waiting for a retest. Only the result of a retest moves it on.'
        : finding.status === 'closed'
          ? 'This finding is closed. Reopen it if the problem is back.'
          : 'Start the fix first, then send it to retest.',
    );

  await repo.updateFinding(c.tenant, c.organization.id, finding.id, { status });
  if (status === 'retest') await involve(c, finding, [{ id: caller.id, role: 'sender' }]);
  await auditFinding(c, 'finding.status_changed', finding.id, {
    status: { from: finding.status, to: status },
  });
  if (status === 'retest') await notifyTesters(c, finding);
  return details(c, number);
}

/** A report holds every retest. One that closes the finding is never refused for their number. */
async function requireRoomToFail(c: Context, findingId: string) {
  const failed = await c.tenant.retest.count({
    where: {
      organizationId: c.organization.id,
      findingId,
      OR: [{ result: 'failed' }, { confirmation: { confirmed: false } }],
    },
  });
  if (failed >= mostFailedRetests)
    throw conflict(
      'TOO_MANY_RETESTS',
      `This finding has failed ${mostFailedRetests} retests already. Record a new finding.`,
    );
}

export async function recordRetest(
  c: Context,
  number: number,
  { result, notes, evidenceUrl, finishTask: alsoTask, version }: BodyOf<typeof findings.retest>,
): Promise<FindingDetails> {
  const opened = await openFinding(c, number, { lock: true });
  const { finding, caller, is } = opened;
  requireTester(opened);
  if (alsoTask && !(can(caller.role, 'task.manage') && finding.task && is.seesTask))
    throw notAllowed('Only a manager of its project can finish the task that fixes this.');
  requireVersion(opened, version);
  if (finding.status !== 'retest')
    throw conflict(
      'NOT_WAITING_FOR_RETEST',
      'This finding is not waiting for a retest. Its owner sends it when the fix is ready.',
    );
  if (finding.confirmingRetestId)
    throw conflict(
      'WAITS_FOR_CONFIRMATION',
      'This fix passed its retest already. A second person has to confirm it.',
    );
  const passed = result === 'passed';
  const second = passed && needsConfirmation(finding.severity);
  if (second && alsoTask)
    throw conflict(
      'WAITS_FOR_CONFIRMATION',
      'A critical finding closes when a second person confirms it. Its task can be done then.',
    );
  if (!passed) await requireRoomToFail(c, finding.id);
  if (passed) requireEvidence(finding.severity, evidenceUrl);

  const retest = await c.tenant.retest.create({
    data: {
      organizationId: c.organization.id,
      findingId: finding.id,
      cycle: finding.cycle,
      testerId: caller.id,
      result,
      notes,
      evidenceUrl,
      severityAtTest: finding.severity,
    },
  });
  if (second) {
    await repo.updateFinding(c.tenant, c.organization.id, finding.id, {
      confirmingRetestId: retest.id,
    });
    await auditFinding(c, 'finding.retest_to_confirm', finding.id);
    await notifyConfirmers(c, finding);
    return details(c, number);
  }
  await repo.updateFinding(
    c.tenant,
    c.organization.id,
    finding.id,
    passed ? { status: 'closed', closingRetestId: retest.id } : { status: 'in_progress' },
  );
  await auditFinding(c, passed ? 'finding.retest_passed' : 'finding.retest_failed', finding.id, {
    status: { from: 'retest', to: passed ? 'closed' : 'in_progress' },
  });
  if (passed && alsoTask && finding.task) await finishTask(c, finding.task, number);
  await notifyFinding(c, finding.ownerId, passed ? 'finding_closed' : 'retest_failed', finding.id);
  return details(c, number);
}

/** R11: the second person closes it, or sends it back to work. */
export async function confirmFix(
  c: Context,
  number: number,
  { confirmed, notes, finishTask: alsoTask, version }: BodyOf<typeof findings.confirm>,
): Promise<FindingDetails> {
  const opened = await openFinding(c, number, { lock: true });
  const { finding, caller, is } = opened;
  requireConfirmer(opened);
  if (alsoTask && !(can(caller.role, 'task.manage') && finding.task && is.seesTask))
    throw notAllowed('Only a manager of its project can finish the task that fixes this.');
  requireVersion(opened, version);
  const retestId = finding.confirmingRetestId;
  if (!retestId)
    throw conflict(
      'NOT_WAITING_FOR_CONFIRMATION',
      'This finding is not waiting for a confirmation. A passed retest of it comes first.',
    );
  if (!confirmed) await requireRoomToFail(c, finding.id);
  const { testerId } = await c.tenant.retest.findUniqueOrThrow({
    where: { id: retestId, organizationId: c.organization.id },
    select: { testerId: true },
  });

  await c.tenant.retestConfirmation.create({
    data: {
      organizationId: c.organization.id,
      findingId: finding.id,
      retestId,
      confirmerId: caller.id,
      confirmed,
      notes,
    },
  });
  await repo.updateFinding(c.tenant, c.organization.id, finding.id, {
    confirmingRetestId: null,
    ...(confirmed ? { status: 'closed', closingRetestId: retestId } : { status: 'in_progress' }),
  });
  await auditFinding(
    c,
    confirmed ? 'finding.fix_confirmed' : 'finding.fix_sent_back',
    finding.id,
    { status: { from: 'retest', to: confirmed ? 'closed' : 'in_progress' } },
    notes || undefined,
  );
  if (confirmed && alsoTask && finding.task) await finishTask(c, finding.task, number);
  for (const id of new Set([finding.ownerId, testerId]))
    await notifyFinding(c, id, confirmed ? 'finding_closed' : 'fix_sent_back', finding.id);
  return details(c, number);
}

/** In days. A risk accepted for longer would never be looked at again. */
const longestReview = 366;

export async function closeWithoutFix(
  c: Context,
  number: number,
  body: BodyOf<typeof findings.closeWithoutFix>,
): Promise<FindingDetails> {
  const opened = await openFinding(c, number, {
    permission: 'finding.manage',
    lock: true,
    // Two findings must not close each other at the same time.
    beside: body.kind === 'duplicate' ? body.duplicateOf : null,
  });
  const { finding, caller } = opened;
  if (finding.severity === 'critical' && caller.role !== 'admin')
    throw notAllowed('Only an admin can close a critical finding without a fix.');
  if (opened.is.owner || opened.is.involvedAs.includes('owner'))
    throw notAllowed(
      'You owned this finding since it was last opened, so someone else has to close it.',
    );
  requireVersion(opened, body.version);
  requireOpen(opened);

  let duplicateOfId: string | null = null;
  if (body.kind === 'duplicate') {
    const other = await c.tenant.finding.findFirst({
      where: {
        AND: [
          { organizationId: c.organization.id, number: body.duplicateOf, id: { not: finding.id } },
          findingsVisibleTo(caller),
        ],
      },
      include: { closingClosure: true },
    });
    if (!other) throw wrongField('duplicateOf', 'Enter the number of another finding you can see.');
    // Otherwise two findings could close each other, and the problem would be gone from sight.
    if (other.closingClosure?.kind === 'duplicate')
      throw wrongField('duplicateOf', 'That one is a duplicate too. Enter the one it repeats.');
    duplicateOfId = other.id;
  }
  const reviewOn = body.kind === 'accepted_risk' ? body.reviewOn : null;
  if (reviewOn && reviewOn <= (await today(c)))
    throw wrongField('reviewOn', 'Choose a day after today.');
  if (reviewOn && reviewOn > addDays(await today(c), longestReview))
    throw wrongField('reviewOn', 'Choose a day within a year.');

  const closure = await c.tenant.closure.create({
    data: {
      organizationId: c.organization.id,
      findingId: finding.id,
      cycle: finding.cycle,
      kind: body.kind,
      reason: body.reason,
      approverId: caller.id,
      severityAtClose: finding.severity,
      duplicateOfId,
      reviewOn: reviewOn && fromDay(reviewOn),
    },
  });
  await repo.updateFinding(c.tenant, c.organization.id, finding.id, {
    status: 'closed',
    closingClosureId: closure.id,
    confirmingRetestId: null,
  });
  await auditFinding(
    c,
    'finding.closed_without_fix',
    finding.id,
    {
      status: { from: finding.status, to: 'closed' },
      closure: { from: null, to: body.kind },
      ...(reviewOn && { reviewOn: { from: null, to: reviewOn } }),
    },
    body.reason,
  );
  await notifyFinding(c, finding.ownerId, 'finding_closed', finding.id);
  return details(c, number);
}

export async function reopen(
  c: Context,
  number: number,
  { reason, version }: BodyOf<typeof findings.reopen>,
): Promise<FindingDetails> {
  const opened = await openFinding(c, number, { lock: true });
  const { finding, caller, is } = opened;
  if (!can(caller.role, 'finding.manage') && !is.participant)
    throw notAllowed('Only participants of the assessment, managers and admins can reopen this.');
  requireVersion(opened, version);
  if (finding.status !== 'closed') throw conflict('FINDING_OPEN', 'This finding is open already.');
  if (finding.task) await reopenTask(c, finding.task, number);

  const cycle = finding.cycle + 1;
  await repo.updateFinding(c.tenant, c.organization.id, finding.id, {
    status: 'open',
    cycle,
    closingRetestId: null,
    closingClosureId: null,
  });
  // The new cycle starts with the people who hold it now. Earlier ones may test again, but only
  // once somebody else has tested what they did: closing without a fix is no way round R5.
  const untested =
    finding.closingClosureId === null
      ? []
      : await c.tenant.findingInvolvement.findMany({
          where: {
            organizationId: c.organization.id,
            findingId: finding.id,
            cycle: finding.cycle,
          },
        });
  await involve(c, { id: finding.id, cycle }, [
    ...untested.map(({ membershipId, role }) => ({ id: membershipId, role })),
    { id: finding.ownerId, role: 'owner' },
    ...(finding.task ? [{ id: finding.task.ownerId, role: 'task_owner' as const }] : []),
  ]);
  await auditFinding(
    c,
    'finding.reopened',
    finding.id,
    { status: { from: 'closed', to: 'open' } },
    reason,
  );
  await notifyFinding(c, finding.ownerId, 'finding_reopened', finding.id);
  if (finding.task && finding.task.ownerId !== finding.ownerId)
    await notifyFinding(c, finding.task.ownerId, 'finding_reopened', finding.id);
  return details(c, number);
}

// ---------- Evidence ----------

const requireEvidenceAccess = (opened: OpenFinding) => {
  if (!seesEvidence(opened))
    throw notAllowed('Only participants, its owner, managers and admins work with evidence.');
};

export async function addEvidence(
  c: Context,
  number: number,
  body: BodyOf<typeof findings.addEvidence>,
): Promise<FindingDetails> {
  const opened = await openFinding(c, number, { lock: true });
  requireEvidenceAccess(opened);
  const of = { organizationId: c.organization.id, findingId: opened.finding.id };
  if ((await c.tenant.evidenceLink.count({ where: of })) >= mostEvidence)
    throw conflict('TOO_MUCH_EVIDENCE', `A finding holds at most ${mostEvidence} pieces.`);
  const inAssessment = await c.tenant.evidenceLink.count({
    where: {
      organizationId: c.organization.id,
      finding: { assessmentId: opened.finding.assessmentId },
    },
  });
  if (inAssessment >= mostEvidenceTogether)
    throw conflict(
      'TOO_MUCH_EVIDENCE',
      `An assessment holds at most ${mostEvidenceTogether.toLocaleString('en')} pieces of evidence.`,
    );
  await c.tenant.evidenceLink.create({ data: { ...body, ...of, addedById: opened.caller.id } });
  // Neither the label nor the link: more people can read the history than the evidence.
  await auditFinding(c, 'finding.evidence_added', opened.finding.id);
  return details(c, number);
}

export async function removeEvidence(c: Context, number: number, id: string): Promise<void> {
  const opened = await openFinding(c, number, { lock: true });
  requireEvidenceAccess(opened);
  const where = { organizationId: c.organization.id, findingId: opened.finding.id, id };
  const link = await c.tenant.evidenceLink.findFirst({ where });
  if (!link) throw notFound();
  if (!can(opened.caller.role, 'finding.manage') && link.addedById !== opened.caller.id)
    throw notAllowed('Only the person who added this, managers and admins can remove it.');
  await c.tenant.evidenceLink.deleteMany({ where });
  await auditFinding(c, 'finding.evidence_removed', opened.finding.id);
}
