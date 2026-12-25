import type { audit, QueryOf, ResponseOf } from '@sentineldesk/contracts';
import { addDays, startOfDay } from '../../core/dates';
import { toPage } from '../../core/paging';
import { placeOf, toPlace } from '../../core/place';
import { type Caller, type Context, currentCaller, visibleTo } from '../projects/access';
import { timeZoneOf } from '../tasks/repository';
import { presentEvents } from './present';
import { openRecords } from './records';
import * as repo from './repository';
import type { EventFilters } from './repository';

const findProjects = async (c: Context, caller: Caller, slug?: string) => {
  const rows = await c.tenant.project.findMany({
    where: { organizationId: c.organization.id, ...(slug && { slug }), ...visibleTo(caller) },
    select: { id: true },
  });
  return rows.map(({ id }) => id);
};

/** docs/permissions.md, "What each person can see". Every filter comes on top of this. */
async function allowed(c: Context, caller: Caller): Promise<EventFilters> {
  if (caller.role === 'admin') return {};
  if (caller.role === 'manager') return { projectIds: await findProjects(c, caller) };
  return { actorId: caller.id };
}

async function days(c: Context, from: string | undefined, to: string | undefined) {
  if (!from && !to) return {};
  const timeZone = await timeZoneOf(c.tenant, c.organization.id);
  return {
    since: from ? startOfDay(from, timeZone) : undefined,
    // No day comes after the last one that can be written.
    until: to && to < '9999-12-31' ? startOfDay(addDays(to, 1), timeZone) : undefined,
  };
}

export async function listEvents(
  c: Context,
  { cursor, limit, actor, project, kind, record, from, to }: QueryOf<typeof audit.list>,
): Promise<ResponseOf<typeof audit.list>> {
  const after = toPlace(cursor);
  const caller = await currentCaller(c);
  const wanted: EventFilters = {
    actorId: actor === 'me' ? caller.id : actor,
    projectIds: project ? await findProjects(c, caller, project) : undefined,
    kind,
    recordId: record,
    ...(await days(c, from, to)),
  };
  const allFilters = [await allowed(c, caller), wanted];
  // Nothing can be found in no projects, and looking for it would read the whole trail.
  if (allFilters.some(({ projectIds }) => projectIds?.length === 0))
    return { events: [], next: null };
  const rows = await repo.listEvents(c.tenant, c.organization.id, allFilters, after, limit + 1);
  const { page, next } = toPage(rows, limit, (row) => placeOf(row.at, row.id));
  const records = await openRecords(c, caller, page);
  const events = await presentEvents(c, page);
  return {
    events: events.map((event, index) => {
      const row = page[index]!;
      const { name, project: of } = records.get(row.recordId) ?? { name: null, project: null };
      // Names of people, projects and addresses are also in the changes.
      const open = caller.role === 'admin' || of !== null;
      return {
        ...event,
        record: { kind: row.recordType, id: row.recordId, name, project: of },
        changes: open ? event.changes : {},
        reason: open ? row.reason : null,
      };
    }),
    next,
  };
}
