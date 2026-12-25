import {
  type Assessment,
  type AssessmentDetails,
  type AssessmentSort,
  type assessments,
  type BodyOf,
  nextAssessmentStatuses,
  type QueryOf,
  type ResponseOf,
  Severity,
} from '@sentineldesk/contracts';
import type { Prisma } from '@sentineldesk/database';
import { fromDay, toDay } from '../../core/dates';
import { conflict, invalid, notAllowed, notFound, stale } from '../../core/errors';
import { byDate, byId, byText, type Column, directionOf, orderOf } from '../../core/order';
import { toPage } from '../../core/paging';
import { can, type Permission } from '../../core/permissions';
import { type Caller, type Context, currentCaller, holdAccess } from '../projects/access';
import { withEverything } from '../findings/repository';
import { presentRecords } from '../findings/present';
import { assessmentsVisibleTo } from '../links/access';
import { findSystems } from '../systems/service';
import {
  byName,
  type Changes,
  difference,
  findPeople,
  person,
  replaced,
  shownTo,
  toPerson,
} from '../teams/people';

const withSystems = {
  systems: {
    select: { system: { select: { id: true, name: true, kind: true } } },
    orderBy: [{ system: { name: 'asc' } }, { systemId: 'asc' }],
  },
} as const satisfies Prisma.AssessmentInclude;
const withAll = {
  ...withSystems,
  participants: { select: { membership: person }, orderBy: [...byName] },
} as const satisfies Prisma.AssessmentInclude;
type Row = Prisma.AssessmentGetPayload<{ include: typeof withSystems }>;
type FullRow = Prisma.AssessmentGetPayload<{ include: typeof withAll }>;

const wrongField = (field: string, message: string) =>
  invalid('Check the highlighted fields.', { [field]: message });
const auditAssessment = (c: Context, action: string, id: string, changes: Changes) =>
  c.audit({ action, recordType: 'assessment', recordId: id, changes });
const systemsOf = (row: Row) => row.systems.map(({ system }) => system);
const peopleOf = (row: FullRow) => row.participants.map(({ membership }) => toPerson(membership));

/** Can they see it (404), then does their role allow it (403)? The lock comes first. */
async function open(
  c: Context,
  id: string,
  { permission, lock }: { permission: Permission; lock?: boolean },
): Promise<{ assessment: FullRow; caller: Caller }> {
  const organizationId = c.organization.id;
  if (lock) {
    await holdAccess(c);
    await c.tenant.$queryRaw`
      select id from assessment
      where organization_id = ${organizationId}::uuid and id = ${id}::uuid for update`;
  }
  const caller = await currentCaller(c);
  const assessment = await c.tenant.assessment.findFirst({
    where: { organizationId, id, ...assessmentsVisibleTo(caller) },
    include: withAll,
  });
  if (!assessment) throw notFound();
  if (!can(caller.role, permission)) throw notAllowed();
  return { assessment, caller };
}

// ---------- Reading ----------

async function present(c: Context, rows: Row[]): Promise<Assessment[]> {
  const counts = await c.tenant.$queryRaw<{ id: string; open: number; total: number }[]>`
    select assessment_id as id, count(*)::int as total,
      count(*) filter (where status <> 'closed')::int as open
    from finding
    where organization_id = ${c.organization.id}::uuid
      and assessment_id = any(${rows.map(({ id }) => id)}::uuid[])
    group by assessment_id`;
  return rows.map((row) => {
    const { open = 0, total = 0 } = counts.find(({ id }) => id === row.id) ?? {};
    return {
      id: row.id,
      name: row.name,
      status: row.status,
      startsOn: toDay(row.startsOn),
      endsOn: toDay(row.endsOn),
      systems: systemsOf(row),
      findings: { open, total },
      version: row.version,
    };
  });
}

async function presentDetails(
  c: Context,
  caller: Caller,
  row: FullRow,
): Promise<AssessmentDetails> {
  const [short] = await present(c, [row]);
  const manages = can(caller.role, 'assessment.manage');
  return {
    ...short!,
    scope: row.scope,
    authorizedBy: row.authorizedBy,
    authorizationNote: row.authorizationNote,
    participants: shownTo(c, peopleOf(row)),
    // Whoever sees it takes part or is an admin, and both may add findings.
    may: { manage: manages, addFinding: row.status === 'active', report: manages },
  };
}

const reread = async (c: Context, caller: Caller, id: string) =>
  presentDetails(
    c,
    caller,
    await c.tenant.assessment.findUniqueOrThrow({
      where: { organizationId_id: { organizationId: c.organization.id, id } },
      include: withAll,
    }),
  );

type InOrder = Pick<Row, 'id' | 'name' | 'startsOn'>;
type AssessmentColumn = Column<
  InOrder,
  Prisma.AssessmentWhereInput,
  Prisma.AssessmentOrderByWithRelationInput
>;
const columns: Record<'startsOn' | 'name' | 'id', AssessmentColumn> = {
  startsOn: byDate(
    (row) => row.startsOn,
    (is) => ({ startsOn: is }),
    (startsOn) => ({ startsOn }),
  ),
  name: byText(
    (row) => row.name,
    (is) => ({ name: is }),
    (name) => ({ name }),
  ),
  id: byId(
    (row) => row.id,
    (is) => ({ id: is }),
    (id) => ({ id }),
  ),
};
/** Of equal ones, the latest come first. */
function orderBy(sort: AssessmentSort) {
  const [key, direction] = directionOf(sort);
  return orderOf<InOrder, Prisma.AssessmentWhereInput, Prisma.AssessmentOrderByWithRelationInput>([
    [columns[key], direction],
    ...(key === 'startsOn' ? [] : ([[columns.startsOn, 'desc']] as [AssessmentColumn, 'desc'][])),
    [columns.id, 'desc'],
  ]);
}

export async function listAssessments(
  c: Context,
  { status, sort, cursor, limit }: QueryOf<typeof assessments.list>,
): Promise<ResponseOf<typeof assessments.list>> {
  const order = orderBy(sort);
  const place = order.toPlace(cursor);
  const caller = await currentCaller(c);
  const rows = await c.tenant.assessment.findMany({
    where: {
      organizationId: c.organization.id,
      status,
      AND: [assessmentsVisibleTo(caller), order.after(place)],
    },
    include: withSystems,
    orderBy: order.orderBy,
    take: limit + 1,
  });
  const { page, next } = toPage(rows, limit, order.placeOf);
  return { assessments: await present(c, page), next };
}

export async function getAssessment(c: Context, id: string): Promise<AssessmentDetails> {
  const { assessment, caller } = await open(c, id, { permission: 'assessment.read' });
  return presentDetails(c, caller, assessment);
}

/** Made only from what is recorded, so every number can be checked against its list. */
export async function getReport(
  c: Context,
  id: string,
): Promise<ResponseOf<typeof assessments.report>> {
  const { assessment, caller } = await open(c, id, { permission: 'assessment.manage' });
  const rows = await c.tenant.finding.findMany({
    where: { organizationId: c.organization.id, assessmentId: id },
    include: withEverything,
    orderBy: [{ severity: 'asc' }, { dueOn: 'asc' }, { number: 'asc' }],
  });
  // Whoever may open the report takes part or is an admin, so they may see the evidence.
  const findings = await presentRecords(c, caller, rows, () => true);
  const count = (which: (row: (typeof rows)[number]) => boolean) => rows.filter(which).length;
  const of = (severity: Severity) => ({
    total: count((row) => row.severity === severity),
    open: count((row) => row.severity === severity && row.status !== 'closed'),
  });
  return {
    assessment: await presentDetails(c, caller, assessment),
    generatedAt: new Date().toISOString(),
    generatedBy: c.session.user.name,
    numbers: {
      total: rows.length,
      open: count((row) => row.status !== 'closed'),
      fixed: count((row) => row.closingRetestId !== null),
      closedWithoutFix: count((row) => row.closingClosureId !== null),
      bySeverity: {
        critical: of('critical'),
        high: of('high'),
        medium: of('medium'),
        low: of('low'),
      },
    },
    findings: findings.map(({ version: _version, ...finding }) => finding),
  };
}

// ---------- Changing ----------

const requireUnfinished = ({ status }: FullRow) => {
  if (status === 'completed')
    throw conflict('ASSESSMENT_COMPLETED', 'This assessment is completed and stays as it is.');
};

/** What must be written down before anyone tests anything. */
function missing(row: { scope: string; authorizedBy: string }, systems: number): string[] {
  return [
    ...(row.scope ? [] : ['what may be tested']),
    ...(row.authorizedBy ? [] : ['who authorized it']),
    ...(systems ? [] : ['at least one system']),
  ];
}
const requireReady = (row: { scope: string; authorizedBy: string }, systems: number) => {
  const gaps = missing(row, systems);
  if (gaps.length)
    throw conflict('ASSESSMENT_NOT_READY', `Add ${gaps.join(', ')}. Testing needs all of these.`);
};

const link = (c: Context, assessmentId: string) => ({
  organizationId: c.organization.id,
  assessmentId,
});

export async function createAssessment(
  c: Context,
  { systemIds, participantIds, startsOn, endsOn, ...body }: BodyOf<typeof assessments.create>,
): Promise<AssessmentDetails> {
  await holdAccess(c);
  const caller = await currentCaller(c);
  if (!can(caller.role, 'assessment.manage')) throw notAllowed();
  const systems = await findSystems(c, 'systemIds', systemIds);
  const people = await findPeople(c, 'participantIds', participantIds);

  const { id } = await c.tenant.assessment.create({
    data: {
      ...body,
      organizationId: c.organization.id,
      startsOn: fromDay(startsOn),
      endsOn: fromDay(endsOn),
    },
  });
  const members = new Set([caller.id, ...people.map((one) => one.id)]);
  await c.tenant.assessmentParticipant.createMany({
    data: [...members].map((membershipId) => ({ ...link(c, id), membershipId })),
  });
  await c.tenant.assessmentSystem.createMany({
    data: systems.map((system) => ({ ...link(c, id), systemId: system.id })),
  });
  const created = await reread(c, caller, id);
  await auditAssessment(c, 'assessment.created', id, {
    name: { from: null, to: body.name },
    startsOn: { from: null, to: startsOn },
    endsOn: { from: null, to: endsOn },
    participants: replaced([], created.participants),
    ...(systems.length && { systems: replaced([], systems) }),
  });
  return created;
}

export async function updateAssessment(
  c: Context,
  id: string,
  { version, systemIds, ...wanted }: BodyOf<typeof assessments.update>,
): Promise<AssessmentDetails> {
  const { assessment, caller } = await open(c, id, {
    permission: 'assessment.manage',
    lock: true,
  });
  if (assessment.version !== version) throw stale();
  requireUnfinished(assessment);

  const now = {
    name: assessment.name,
    authorizedBy: assessment.authorizedBy,
    startsOn: toDay(assessment.startsOn),
    endsOn: toDay(assessment.endsOn),
  };
  const changes: Changes = {};
  for (const field of ['name', 'authorizedBy', 'startsOn', 'endsOn'] as const) {
    const to = wanted[field];
    if (to !== undefined && to !== now[field])
      changes[field] = { from: now[field] || null, to: to || null };
  }
  // The scope decides what may be attacked, so unlike a description its old text is kept.
  for (const field of ['scope', 'authorizationNote'] as const) {
    const to = wanted[field];
    if (to !== undefined && to !== assessment[field])
      changes[field] = { from: assessment[field] || null, to: to || null };
  }
  const before = systemsOf(assessment);
  const systems = systemIds ? await findSystems(c, 'systemIds', systemIds) : before;
  const added = systems.filter((system) => !before.some((row) => row.id === system.id));
  const removed = before.filter((system) => !systems.some((row) => row.id === system.id));
  if (added.length || removed.length) changes.systems = replaced(removed, added);

  const dates = {
    startsOn: wanted.startsOn ?? now.startsOn,
    endsOn: wanted.endsOn ?? now.endsOn,
  };
  if (dates.startsOn > dates.endsOn)
    throw wrongField('endsOn', 'The end date must not be before the start date.');
  if (!Object.keys(changes).length) return presentDetails(c, caller, assessment);
  if (assessment.status === 'active')
    requireReady(
      {
        scope: wanted.scope ?? assessment.scope,
        authorizedBy: wanted.authorizedBy ?? assessment.authorizedBy,
      },
      systems.length,
    );
  if (removed.length) {
    const used = await c.tenant.finding.findFirst({
      where: { ...link(c, id), systemId: { in: removed.map((system) => system.id) } },
      select: { inScope: { select: { system: { select: { name: true } } } } },
    });
    if (used)
      throw conflict(
        'SYSTEM_HAS_FINDINGS',
        `${used.inScope.system.name} has findings here, so it stays part of the assessment.`,
      );
    await c.tenant.assessmentSystem.deleteMany({
      where: { ...link(c, id), systemId: { in: removed.map((system) => system.id) } },
    });
  }
  await c.tenant.assessmentSystem.createMany({
    data: added.map((system) => ({ ...link(c, id), systemId: system.id })),
  });
  await c.tenant.assessment.update({
    where: { organizationId_id: { organizationId: c.organization.id, id } },
    data: {
      ...wanted,
      startsOn: fromDay(dates.startsOn),
      endsOn: fromDay(dates.endsOn),
      version: { increment: 1 },
    },
  });
  await auditAssessment(c, 'assessment.updated', id, changes);
  return reread(c, caller, id);
}

/** Also when it is completed: people come and go, and access must follow. */
export async function changeParticipants(
  c: Context,
  id: string,
  body: BodyOf<typeof assessments.changeParticipants>,
): Promise<AssessmentDetails> {
  const { assessment, caller } = await open(c, id, {
    permission: 'assessment.manage',
    lock: true,
  });
  const { added, removed } = difference(
    peopleOf(assessment),
    await findPeople(c, 'add', body.add),
    await findPeople(c, 'remove', body.remove, { suspendedToo: true }),
    'remove',
  );
  if (!added.length && !removed.length) return presentDetails(c, caller, assessment);
  await c.tenant.assessmentParticipant.createMany({
    data: added.map(({ id: membershipId }) => ({ ...link(c, id), membershipId })),
  });
  await c.tenant.assessmentParticipant.deleteMany({
    where: { ...link(c, id), membershipId: { in: removed.map((one) => one.id) } },
  });
  await auditAssessment(c, 'assessment.participants_changed', id, {
    participants: replaced(removed, added),
  });
  // Not opened again: a manager may have just removed themself, and their next request gets 404.
  return reread(c, caller, id);
}

export async function changeStatus(
  c: Context,
  id: string,
  { status, version }: BodyOf<typeof assessments.changeStatus>,
): Promise<AssessmentDetails> {
  const { assessment, caller } = await open(c, id, {
    permission: 'assessment.manage',
    lock: true,
  });
  if (assessment.version !== version) throw stale();
  if (!nextAssessmentStatuses[assessment.status].includes(status))
    throw conflict(
      'WRONG_STATUS_STEP',
      'An assessment goes from draft to active to completed, one step at a time.',
    );
  if (status === 'active') requireReady(assessment, assessment.systems.length);
  await c.tenant.assessment.update({
    where: { organizationId_id: { organizationId: c.organization.id, id } },
    data: { status, version: { increment: 1 } },
  });
  await auditAssessment(c, 'assessment.status_changed', id, {
    status: { from: assessment.status, to: status },
  });
  return reread(c, caller, id);
}
