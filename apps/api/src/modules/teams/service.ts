import type { BodyOf, Team, teams } from '@sentineldesk/contracts';
import { notAllowed, notFound, stale } from '../../core/errors';
import { can } from '../../core/permissions';
import { type Context, currentCaller } from '../projects/access';
import { type Changes, difference, findPeople, namesOf, shownTo, toPerson } from './people';
import * as repo from './repository';
import type { TeamRow } from './repository';

const membersOf = (team: TeamRow) => team.members.map((row) => toPerson(row.membership));
const present = (team: TeamRow): Team => ({
  id: team.id,
  name: team.name,
  members: membersOf(team),
  version: team.version,
});

const auditTeam = (c: Context, action: string, id: string, changes: Changes) =>
  c.audit({ action, recordType: 'team', recordId: id, changes });

export async function listTeams(c: Context): Promise<{ teams: Team[] }> {
  const teams = (await repo.listTeams(c.tenant, c.organization.id)).map(present);
  return { teams: teams.map((team) => ({ ...team, members: shownTo(c, team.members) })) };
}

export async function createTeam(
  c: Context,
  { name, memberIds }: BodyOf<typeof teams.create>,
): Promise<Team> {
  const caller = await currentCaller(c);
  if (!can(caller.role, 'team.manage')) throw notAllowed();
  const people = await findPeople(c, 'memberIds', memberIds);

  const { id } = await repo.createTeam(c.tenant, c.organization.id, name);
  const ids = new Set([caller.id, ...people.map((person) => person.id)]);
  await repo.addMembers(c.tenant, c.organization.id, id, [...ids]);
  const team = await repo.lockTeam(c.tenant, c.organization.id, id);
  await auditTeam(c, 'team.created', id, {
    name: { from: null, to: name },
    members: { from: null, to: namesOf(membersOf(team!)) },
  });
  return present(team!);
}

/**
 * For every change to a team. Everyone sees the teams, so a refusal is 403. A team gives access to
 * its projects: a manager outside it must not be able to let themself in (D26). Role and team are
 * read after the lock, because both may have changed while this request waited.
 */
async function openTeam(c: Context, id: string): Promise<TeamRow> {
  const team = await repo.lockTeam(c.tenant, c.organization.id, id);
  const caller = await currentCaller(c);
  if (!team) throw notFound();
  const inTeam = team.members.some((row) => row.membership.id === caller.id);
  if (!can(caller.role, 'team.manage') || (caller.role !== 'admin' && !inTeam))
    throw notAllowed('Only an admin or a manager in this team can change it.');
  return team;
}

export async function renameTeam(
  c: Context,
  id: string,
  { name, version }: BodyOf<typeof teams.rename>,
): Promise<Team> {
  const team = await openTeam(c, id);
  if (team.version !== version) throw stale();
  if (team.name === name) return present(team);

  const after = await repo.updateTeam(c.tenant, c.organization.id, id, { name });
  await auditTeam(c, 'team.renamed', id, { name: { from: team.name, to: name } });
  return present(after);
}

export async function changeMembers(
  c: Context,
  id: string,
  body: BodyOf<typeof teams.changeMembers>,
): Promise<Team> {
  const team = await openTeam(c, id);
  const { added, removed } = difference(
    membersOf(team),
    await findPeople(c, 'add', body.add),
    await findPeople(c, 'remove', body.remove, { suspendedToo: true }),
    'remove',
  );
  if (!added.length && !removed.length) return present(team);

  const ids = (people: { id: string }[]) => people.map((person) => person.id);
  await repo.addMembers(c.tenant, c.organization.id, id, ids(added));
  await repo.removeMembers(c.tenant, c.organization.id, id, ids(removed));
  const after = await repo.updateTeam(c.tenant, c.organization.id, id);
  await auditTeam(c, 'team.members_changed', id, {
    members: { from: namesOf(removed), to: namesOf(added) },
  });
  return present(after);
}

export async function deleteTeam(c: Context, id: string): Promise<void> {
  const team = await openTeam(c, id);
  // The links to its projects go with the team, so this event is the only trace of them.
  const projects = await repo.listProjectsOf(c.tenant, c.organization.id, id);
  await repo.deleteTeam(c.tenant, c.organization.id, id);
  await auditTeam(c, 'team.deleted', id, {
    name: { from: team.name, to: null },
    members: { from: namesOf(membersOf(team)), to: null },
    projects: { from: namesOf(projects), to: null },
  });
}
