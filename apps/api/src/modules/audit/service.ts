import type { audit, QueryOf, ResponseOf } from '@sentineldesk/contracts';
import { addDays, startOfDay } from '../../core/dates';
import { toPage } from '../../core/paging';
import { placeOf, toPlace } from '../../core/place';
import { type Caller, type Context, currentCaller, visibleTo } from '../projects/access';
import { assessmentsVisibleTo, findingsVisibleTo } from '../links/access';
import { timeZoneOf } from '../tasks/repository';
import { presentEvents } from './present';
import { openRecords } from './records';
import * as repo from './repository';
import type { EventFilters } from './repository';

const ids = (rows: { id: string }[]) => rows.map(({ id }) => id);

/** One project with its tasks and the findings they fix, or everything the caller sees. */
async function findAbout(c: Context, caller: Caller, slug?: string) {
  const organizationId = c.organization.id;
  const select = { id: true } as const;
  const projects = await c.tenant.project.findMany({
    where: { organizationId, ...(slug && { slug }), ...visibleTo(caller) },
    select,
  });
  const findings = await c.tenant.finding.findMany({
    where: {
      organizationId,
      ...(slug ? { task: { project: { slug, ...visibleTo(caller) } } } : findingsVisibleTo(caller)),
    },
    select,
  });
  const assessments = slug
    ? []
    : await c.tenant.assessment.findMany({
        where: { organizationId, ...assessmentsVisibleTo(caller) },
        select,
      });
  return { projectIds: ids(projects), findingIds: ids(findings), assessmentIds: ids(assessments) };
}

/** docs/permissions.md, "What each person can see". Every filter comes on top of this. */
async function allowed(c: Context, caller: Caller): Promise<EventFilters> {
  if (caller.role === 'admin') return {};
  if (caller.role === 'manager') return { about: await findAbout(c, caller) };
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

export const listEvents = async (c: Context, query: QueryOf<typeof audit.list>) =>
  eventsFor(c, await currentCaller(c), query);

export async function eventsFor(
  c: Context,
  caller: Caller,
  { cursor, limit, actor, project, kind, record, from, to }: QueryOf<typeof audit.list>,
): Promise<ResponseOf<typeof audit.list>> {
  const after = toPlace(cursor);
  const wanted: EventFilters = {
    actorId: actor === 'me' ? caller.id : actor,
    about: project ? await findAbout(c, caller, project) : undefined,
    kind,
    recordId: record,
    ...(await days(c, from, to)),
  };
  const allFilters = [await allowed(c, caller), wanted];
  // Nothing can be found about nothing, and looking for it would read the whole trail.
  if (allFilters.some(({ about }) => about && Object.values(about).every((of) => !of.length)))
    return { events: [], next: null };
  const rows = await repo.listEvents(c.tenant, c.organization.id, allFilters, after, limit + 1);
  const { page, next } = toPage(rows, limit, (row) => placeOf(row.at, row.id));
  const records = await openRecords(c, caller, page);
  const events = await presentEvents(c, caller, page);
  return {
    events: events.map((event, index) => {
      const row = page[index]!;
      const record = records.get(row.recordId);
      const open = caller.role === 'admin' || record?.open;
      return {
        ...event,
        record: {
          kind: row.recordType,
          id: row.recordId,
          name: record?.name ?? null,
          project: record?.project ?? null,
          number: record?.number ?? null,
        },
        changes: open ? event.changes : {},
        reason: open ? event.reason : null,
      };
    }),
    next,
  };
}
