import {
  type BodyOf,
  nextStatuses,
  type QueryOf,
  type ResponseOf,
  type Task,
  type TaskDetails,
  type TaskNumbers,
  type tasks,
  type TaskStatus,
  wrongOrder,
} from '@sentineldesk/contracts';
import { fromDay, toDay, todayIn } from '../../core/dates';
import { conflict, invalid, notAllowed, stale } from '../../core/errors';
import { toPage } from '../../core/paging';
import { can } from '../../core/permissions';
import { placeOf, toPlace } from '../../core/place';
import {
  type Caller,
  type Context,
  currentCaller,
  openProject,
  openTask,
  ownersWithAccess,
  requireActive,
  visibleTo,
} from '../projects/access';
import { findingsOfTasks } from '../links/numbers';
import { involveTaskOwner, requireFindingsClosed } from '../links/rules';
import { notify } from '../notifications/notify';
import { type Changes, replaced, toPerson } from '../teams/people';
import * as repo from './repository';
import type { TaskRow } from './repository';

const wrongField = (field: string, message: string) =>
  invalid('Check the highlighted fields.', { [field]: message });

const auditTask = (c: Context, action: string, taskId: string, changes: Changes) =>
  c.audit({ action, recordType: 'task', recordId: taskId, changes });

const dayOrNull = (date: Date | null) => date && toDay(date);

// ---------- Reading ----------

export async function presentTasks(c: Context, rows: TaskRow[], today: string): Promise<Task[]> {
  const withAccess = await ownersWithAccess(c.tenant, c.organization.id, rows);
  const findings = await findingsOfTasks(
    c.tenant,
    c.organization.id,
    rows.map(({ id }) => id),
  );
  const none = { open: 0, worst: null, conflictOn: null };
  const findingsOf = (id: string) => findings.find(({ taskId }) => taskId === id) ?? none;
  return rows.map((task) => ({
    id: task.id,
    project: {
      slug: task.project.slug,
      name: task.project.name,
      status: task.project.status,
    },
    title: task.title,
    owner: { ...toPerson(task.owner), active: withAccess.has(task.id) },
    status: task.status,
    priority: task.priority,
    startsOn: toDay(task.startsOn),
    endsOn: toDay(task.endsOn),
    late: task.status !== 'done' && task.project.status === 'active' && toDay(task.endsOn) < today,
    findings: {
      open: findingsOf(task.id).open,
      worst: findingsOf(task.id).worst,
      conflictOn: dayOrNull(findingsOf(task.id).conflictOn),
    },
    version: task.version,
  }));
}

export const today = async (c: Context) =>
  todayIn(await repo.timeZoneOf(c.tenant, c.organization.id));

async function presentDetails(c: Context, row: TaskRow): Promise<TaskDetails> {
  const [task] = await presentTasks(c, [row], await today(c));
  return {
    ...task!,
    description: row.description,
    doneAt: row.doneAt?.toISOString() ?? null,
  };
}

/** `unfinished`, `late` and `dueSoon` only narrow the list when they are true. */
export async function listTasks(
  c: Context,
  { cursor, limit, owner, ...filters }: QueryOf<typeof tasks.list>,
): Promise<ResponseOf<typeof tasks.list>> {
  const after = toPlace(cursor);
  const caller = await currentCaller(c);
  const now = await today(c);
  const rows = await repo.listTasks(
    c.tenant,
    c.organization.id,
    visibleTo(caller),
    {
      ...filters,
      ownerId: owner === 'me' ? caller.id : owner,
    },
    now,
    after,
    limit + 1,
  );
  const { page, next } = toPage(rows, limit, (task) => placeOf(task.endsOn, task.id));
  return { tasks: await presentTasks(c, page, now), next };
}

/** For the home page. The same rules as the list, so a number and the list behind it agree. */
export async function countTasks(
  c: Context,
  caller: Caller,
  of: 'me' | 'everyone',
  now: string,
): Promise<TaskNumbers> {
  const count = (filter: 'unfinished' | 'late' | 'dueSoon') =>
    repo.countTasks(
      c.tenant,
      c.organization.id,
      visibleTo(caller),
      { [filter]: true, ownerId: of === 'me' ? caller.id : undefined },
      now,
    );
  return {
    unfinished: await count('unfinished'),
    late: await count('late'),
    dueSoon: await count('dueSoon'),
  };
}

export async function getTask(c: Context, id: string): Promise<TaskDetails> {
  await openTask(c, id, { permission: 'task.read' });
  return presentDetails(c, await repo.findTask(c.tenant, c.organization.id, id));
}

// ---------- Changing ----------

/** The same answer for everyone who cannot own it, so it never tells whether an id exists. */
async function findOwner(c: Context, projectId: string, id: string) {
  const owner = await repo.findPossibleOwner(c.tenant, c.organization.id, projectId, id);
  if (!owner) throw wrongField('ownerId', 'Choose someone who can see this project.');
  return owner;
}

export async function createTask(
  c: Context,
  slug: string,
  { startsOn, endsOn, ...body }: BodyOf<typeof tasks.create>,
): Promise<TaskDetails> {
  const { project } = await openProject(c, slug, { permission: 'task.manage', lock: true });
  requireActive(project);
  const owner = await findOwner(c, project.id, body.ownerId);

  const task = await repo.createTask(c.tenant, {
    ...body,
    organizationId: c.organization.id,
    projectId: project.id,
    startsOn: fromDay(startsOn),
    endsOn: fromDay(endsOn),
  });
  await auditTask(c, 'task.created', task.id, {
    title: { from: null, to: body.title },
    owner: replaced([], [toPerson(owner)]),
    priority: { from: null, to: body.priority },
    startsOn: { from: null, to: startsOn },
    endsOn: { from: null, to: endsOn },
  });
  await notify(c, task.ownerId, 'assigned', { taskId: task.id });
  return presentDetails(c, task);
}

export async function updateTask(
  c: Context,
  id: string,
  { version, ...wanted }: BodyOf<typeof tasks.update>,
): Promise<TaskDetails> {
  const { task } = await openTask(c, id, { permission: 'task.manage', lock: true });
  requireActive(task.project);
  if (task.version !== version) throw stale();

  const before = await repo.findTask(c.tenant, c.organization.id, id);
  const now = {
    title: before.title,
    priority: before.priority,
    startsOn: toDay(before.startsOn),
    endsOn: toDay(before.endsOn),
  };
  const changes: Changes = {};
  for (const field of ['title', 'priority', 'startsOn', 'endsOn'] as const) {
    const to = wanted[field];
    if (to !== undefined && to !== now[field]) changes[field] = { from: now[field], to };
  }
  // The history says that the description changed, not what it said.
  if (wanted.description !== undefined && wanted.description !== before.description)
    changes.description = { from: null, to: null };
  // Someone who lost access may stay the owner, but cannot become one.
  if (wanted.ownerId !== undefined && wanted.ownerId !== before.ownerId) {
    const owner = await findOwner(c, before.projectId, wanted.ownerId);
    changes.owner = replaced([toPerson(before.owner)], [toPerson(owner)]);
  }
  const startsOn = wanted.startsOn ?? now.startsOn;
  const endsOn = wanted.endsOn ?? now.endsOn;
  if (startsOn > endsOn) throw wrongField('endsOn', wrongOrder);
  if (!Object.keys(changes).length) return presentDetails(c, before);

  const after = await repo.updateTask(c.tenant, c.organization.id, id, {
    ...wanted,
    startsOn: fromDay(startsOn),
    endsOn: fromDay(endsOn),
  });
  await auditTask(c, 'task.updated', id, changes);
  if (changes.owner) {
    // R5: neither the old nor the new owner may retest what this task fixes.
    await involveTaskOwner(c, id, after.ownerId);
    await notify(c, after.ownerId, 'assigned', { taskId: id });
  }
  return presentDetails(c, after);
}

const statusNames: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  in_review: 'In review',
  done: 'Done',
};

export async function changeStatus(
  c: Context,
  id: string,
  { status, version }: BodyOf<typeof tasks.changeStatus>,
): Promise<TaskDetails> {
  const { task, caller } = await openTask(c, id, { permission: 'task.read', lock: true });
  if (!can(caller.role, 'task.manage') && task.ownerId !== caller.id)
    throw notAllowed('Only its owner or a manager can change the status of this task.');
  requireActive(task.project);
  if (task.version !== version) throw stale();
  const possible = nextStatuses[task.status];
  if (!possible.includes(status))
    throw conflict(
      'WRONG_STATUS_STEP',
      `This task is ${statusNames[task.status]}. It can only move to ${possible
        .map((step) => statusNames[step])
        .join(' or ')}.`,
    );

  if (status === 'done') await requireFindingsClosed(c, id);

  const after = await repo.updateTask(c.tenant, c.organization.id, id, {
    status,
    doneAt: status === 'done' ? new Date() : null,
  });
  await auditTask(c, 'task.status_changed', id, { status: { from: task.status, to: status } });
  return presentDetails(c, after);
}
