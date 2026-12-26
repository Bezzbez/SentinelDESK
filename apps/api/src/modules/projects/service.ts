import {
  type BodyOf,
  Id,
  nextProjectStatuses,
  type Project,
  type ProjectDetails,
  type projects,
  type QueryOf,
  type ResponseOf,
} from '@sentineldesk/contracts';
import type { Prisma } from '@sentineldesk/database';
import { fromDay, toDay, todayIn } from '../../core/dates';
import { conflict, invalid, notAllowed, stale } from '../../core/errors';
import { fromCursor, toPage } from '../../core/paging';
import { can } from '../../core/permissions';
import { findingsOfProjects, isAtRisk, isBlocked } from '../links/numbers';
import { requireFinishable } from '../links/rules';
import {
  type Changes,
  difference,
  findPeople,
  findTeams,
  replaced,
  shownTo,
  toPerson,
} from '../teams/people';
import {
  type Caller,
  type Context,
  currentCaller,
  holdAccess,
  openProject,
  requireActive,
  visibleTo,
} from './access';
import * as repo from './repository';
import type { DetailsRow, ProjectRow } from './repository';

const toChange = { permission: 'project.manage', lock: true } as const;
const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

const auditProject = (c: Context, action: string, id: string, changes: Changes) =>
  c.audit({ action, recordType: 'project', recordId: id, changes });

// ---------- Reading ----------

async function present(c: Context, rows: ProjectRow[], now?: string): Promise<Project[]> {
  const today = now ?? todayIn(await repo.findTimeZone(c.tenant, c.organization.id));
  const counts = await repo.countTasks(c.tenant, c.organization.id, ids(rows), today);
  const allFindings = await findingsOfProjects(c.tenant, c.organization.id, ids(rows));
  return rows.map((row) => {
    const { total, done, late } = counts.find((count) => count.projectId === row.id) ?? {
      total: 0,
      done: 0,
      late: 0,
    };
    const { open, critical, conflicts } = allFindings.find((of) => of.projectId === row.id) ?? {
      open: 0,
      critical: 0,
      conflicts: 0,
    };
    // Nothing is late in a project that has ended.
    const active = row.status === 'active';
    const lateNow = active ? late : 0;
    const conflictsNow = active ? conflicts : 0;
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      summary: row.summary,
      lead: toPerson(row.lead),
      status: row.status,
      endsOn: row.endsOn && toDay(row.endsOn),
      health: critical ? 'blocked' : lateNow || conflictsNow ? 'at_risk' : null,
      tasks: { total, done, late: lateNow },
      findings: { open, critical, conflicts: conflictsNow },
      version: row.version,
    };
  });
}

const membersOf = (row: DetailsRow) => row.members.map(({ membership }) => toPerson(membership));
const teamsOf = (row: DetailsRow) => row.teams.map(({ team }) => team);

async function details(c: Context, id: string): Promise<ProjectDetails> {
  const row = await repo.findDetails(c.tenant, c.organization.id, id);
  const [project] = await present(c, [row]);
  const people = await repo.listPeople(c.tenant, c.organization.id, id);
  return {
    ...project!,
    members: shownTo(c, membersOf(row)),
    teams: teamsOf(row),
    people: people.map(toPerson),
  };
}

/**
 * The cursor is only an id, because a long name would not fit in the 200 characters of the contract.
 * The project must be one the caller can see: otherwise its place in the list would tell its name.
 */
async function findPlace(c: Context, caller: Caller, cursor: string | undefined) {
  const values = fromCursor(cursor, 1);
  if (!values) return null;
  const { data: id } = Id.safeParse(values[0]);
  const place = id && (await repo.findPlace(c.tenant, c.organization.id, visibleTo(caller), id));
  if (!place) throw invalid('This page link is not valid. Start again from the first page.');
  return place;
}

export async function listProjects(
  c: Context,
  { status, health, search, cursor, limit }: QueryOf<typeof projects.list>,
): Promise<ResponseOf<typeof projects.list>> {
  const caller = await currentCaller(c);
  const after = await findPlace(c, caller, cursor);
  const rows = await repo.listProjects(c.tenant, c.organization.id, visibleTo(caller), {
    status,
    health:
      health === 'blocked'
        ? isBlocked
        : health === 'at_risk'
          ? isAtRisk(c.tenant, todayIn(await repo.findTimeZone(c.tenant, c.organization.id)))
          : {},
    search,
    after,
    take: limit + 1,
  });
  const { page, next } = toPage(rows, limit, (row) => [row.id]);
  return { projects: await present(c, page), next };
}

/**
 * For the home page: active projects, those in trouble first, and how many are in trouble. `now`
 * is today's date.
 */
export async function listByTrouble(c: Context, caller: Caller, now: string, most: number) {
  const organizationId = c.organization.id;
  const visible = visibleTo(caller);
  const active = (health: Prisma.ProjectWhereInput, take?: number) =>
    repo.listActiveIds(c.tenant, organizationId, visible, health, take);
  const blocked = await active(isBlocked);
  const atRisk = await active(isAtRisk(c.tenant, now));
  const first = [...blocked, ...atRisk].slice(0, most);
  if (first.length < most)
    first.push(...(await active({ id: { notIn: first } }, most - first.length)));

  const rows = await repo.listProjects(c.tenant, organizationId, visible, {
    status: 'active',
    health: { id: { in: first } },
    after: null,
    take: most,
  });
  rows.sort((a, b) => first.indexOf(a.id) - first.indexOf(b.id));
  return {
    blocked: blocked.length,
    atRisk: atRisk.length,
    projects: rows.length ? await present(c, rows, now) : [],
  };
}

export async function getProject(c: Context, slug: string): Promise<ProjectDetails> {
  const { project } = await openProject(c, slug, { permission: 'project.read' });
  return details(c, project.id);
}

// ---------- Changing ----------

export async function createProject(
  c: Context,
  body: BodyOf<typeof projects.create>,
): Promise<ProjectDetails> {
  await holdAccess(c);
  const caller = await currentCaller(c);
  if (!can(caller.role, 'project.create')) throw notAllowed();
  const { name, summary, endsOn } = body;
  const [lead] = await findPeople(c, 'leadId', [body.leadId]);
  const people = await findPeople(c, 'memberIds', body.memberIds);
  const teams = await findTeams(c, 'teamIds', body.teamIds);

  const { id } = await repo.createProject(c.tenant, {
    organizationId: c.organization.id,
    name,
    summary,
    leadId: lead!.id,
    endsOn: endsOn && fromDay(endsOn),
  });
  const memberIds = new Set([caller.id, lead!.id, ...ids(people)]);
  await repo.addMembers(c.tenant, c.organization.id, id, [...memberIds]);
  await repo.addTeams(c.tenant, c.organization.id, id, ids(teams));
  const created = await details(c, id);
  await auditProject(c, 'project.created', id, {
    name: { from: null, to: name },
    ...(summary && { summary: { from: null, to: summary } }),
    lead: replaced([], [lead!]),
    ...(endsOn && { endsOn: { from: null, to: endsOn } }),
    members: replaced([], created.members),
    ...(teams.length && { teams: replaced([], teams) }),
  });
  return created;
}

export async function updateProject(
  c: Context,
  slug: string,
  { version, leadId, ...wanted }: BodyOf<typeof projects.update>,
): Promise<ProjectDetails> {
  const { project } = await openProject(c, slug, toChange);
  requireActive(project);
  if (project.version !== version) throw stale();

  const before = await repo.findDetails(c.tenant, c.organization.id, project.id);
  const now = {
    name: before.name,
    summary: before.summary,
    endsOn: before.endsOn && toDay(before.endsOn),
  };
  const changes: Changes = {};
  for (const field of ['name', 'summary', 'endsOn'] as const) {
    const to = wanted[field];
    if (to !== undefined && to !== now[field]) changes[field] = { from: now[field], to };
  }
  // A suspended lead may stay until someone replaces them, so only a new one is checked.
  const [lead] =
    leadId && leadId.toLowerCase() !== before.leadId ? await findPeople(c, 'leadId', [leadId]) : [];
  if (lead) {
    changes.lead = replaced([toPerson(before.lead)], [lead]);
    const { added } = difference(membersOf(before), [lead], [], 'leadId');
    await repo.addMembers(c.tenant, c.organization.id, project.id, ids(added));
    if (added.length) changes.members = replaced([], [lead]);
  }
  if (!Object.keys(changes).length) return details(c, project.id);

  await repo.updateProject(c.tenant, c.organization.id, project.id, {
    ...wanted,
    endsOn: wanted.endsOn && fromDay(wanted.endsOn),
    leadId: lead?.id,
  });
  await auditProject(c, 'project.updated', project.id, changes);
  return details(c, project.id);
}

export async function changeAccess(
  c: Context,
  slug: string,
  body: BodyOf<typeof projects.changeAccess>,
): Promise<ProjectDetails> {
  const { project } = await openProject(c, slug, toChange);
  requireActive(project);
  const before = await repo.findDetails(c.tenant, c.organization.id, project.id);
  const members = difference(
    membersOf(before),
    await findPeople(c, 'addMembers', body.addMembers),
    await findPeople(c, 'removeMembers', body.removeMembers, { suspendedToo: true }),
    'removeMembers',
  );
  const teams = difference(
    teamsOf(before),
    await findTeams(c, 'addTeams', body.addTeams),
    await findTeams(c, 'removeTeams', body.removeTeams),
    'removeTeams',
  );
  if (ids(members.removed).includes(project.leadId))
    throw conflict(
      'LEAD_STAYS',
      `${before.lead.user.name} leads this project. Choose another lead first, then remove them.`,
    );

  const changes: Changes = {};
  for (const [field, { added, removed }] of Object.entries({ members, teams }))
    if (added.length || removed.length) changes[field] = replaced(removed, added);
  if (!Object.keys(changes).length) return details(c, project.id);

  await repo.addMembers(c.tenant, c.organization.id, project.id, ids(members.added));
  await repo.removeMembers(c.tenant, c.organization.id, project.id, ids(members.removed));
  await repo.addTeams(c.tenant, c.organization.id, project.id, ids(teams.added));
  await repo.removeTeams(c.tenant, c.organization.id, project.id, ids(teams.removed));
  await repo.updateProject(c.tenant, c.organization.id, project.id);
  await auditProject(c, 'project.access_changed', project.id, changes);
  // Not opened again: a manager may have just removed themself. While the project is locked this
  // still shows only what they could see when they asked, and their next request gets 404.
  return details(c, project.id);
}

export async function changeStatus(
  c: Context,
  slug: string,
  { status, version }: BodyOf<typeof projects.changeStatus>,
): Promise<ProjectDetails> {
  const { project } = await openProject(c, slug, toChange);
  if (project.version !== version) throw stale();
  if (!nextProjectStatuses[project.status].includes(status))
    throw conflict(
      'WRONG_STATUS_STEP',
      `This project is ${project.status}. It can only become ${nextProjectStatuses[project.status].join(' or ')}.`,
    );

  if (status !== 'active') await requireFinishable(c, project.id, status);

  await repo.updateProject(c.tenant, c.organization.id, project.id, { status });
  await auditProject(c, 'project.status_changed', project.id, {
    status: { from: project.status, to: status },
  });
  return details(c, project.id);
}
