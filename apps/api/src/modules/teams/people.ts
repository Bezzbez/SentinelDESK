import type { Person } from '@sentineldesk/contracts';
import { invalid } from '../../core/errors';
import { can } from '../../core/permissions';
import type { Context } from '../projects/access';
import * as repo from './repository';
import type { PersonRow } from './repository';

/** For the projects module, which has no repository access here. */
export { byName, person } from './repository';

/** What an audit event says about each field: the old and the new value, in words. */
interface Change {
  from: string | null;
  to: string | null;
  fromIds?: string[];
  toIds?: string[];
}
export type Changes = Record<string, Change>;

const isActive = (row: PersonRow) => row.status === 'active' && row.user.status === 'active';
export const toPerson = (row: PersonRow): Person => ({
  id: row.id,
  name: row.user.name,
  active: isActive(row),
});

/** Members of the organization do not see who is suspended (D17). */
export const shownTo = ({ membership }: Context, people: Person[]) =>
  can(membership.role, 'member.details') ? people : people.filter((person) => person.active);

const namesOf = (rows: { name: string }[]) => rows.map((row) => row.name).join(', ') || null;

interface Named {
  id: string;
  name: string;
}
/** For people, teams and projects. With their ids, because names can change and can be copied. */
export const replaced = (from: Named[], to: Named[]): Change => ({
  from: namesOf(from),
  to: namesOf(to),
  fromIds: from.map(({ id }) => id),
  toIds: to.map(({ id }) => id),
});

const wrong = (field: string, message: string) =>
  invalid('Check the highlighted fields.', { [field]: message });

/**
 * Turns ids from a request into rows. Every id that cannot be used gets the same answer, so it
 * never tells whether the id exists somewhere else.
 */
function requireAll<T>(field: string, ids: string[], rows: T[], message: string) {
  // An id may be sent twice or in capitals. PostgreSQL sees the same id.
  if (rows.length !== new Set(ids.map((id) => id.toLowerCase())).size) throw wrong(field, message);
  return rows;
}

/** Suspended people can be taken out of something, but not added to it. */
export async function findPeople(
  c: Context,
  field: string,
  ids: string[],
  { suspendedToo = false } = {},
) {
  if (!ids.length) return [];
  const rows = await repo.findPeople(c.tenant, c.organization.id, ids);
  return requireAll(
    field,
    ids,
    rows.filter((row) => suspendedToo || isActive(row)),
    'Choose active members of this organization.',
  ).map(toPerson);
}

export async function findTeams(c: Context, field: string, ids: string[]) {
  if (!ids.length) return [];
  const rows = await repo.findTeams(c.tenant, c.organization.id, ids);
  return requireAll(field, ids, rows, 'Choose teams of this organization.');
}

/** What really changes: leaves out who is already there, and who is already gone. */
export function difference<T extends { id: string }>(
  current: { id: string }[],
  add: T[],
  remove: T[],
  removeField: string,
) {
  const has = (list: { id: string }[], { id }: T) => list.some((row) => row.id === id);
  if (remove.some((row) => has(add, row)))
    throw wrong(removeField, 'You cannot add and remove the same one at once.');
  return {
    added: add.filter((row) => !has(current, row)),
    removed: remove.filter((row) => has(current, row)),
  };
}
