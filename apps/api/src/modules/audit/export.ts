import type { audit, AuditEvent, QueryOf } from '@sentineldesk/contracts';
import { type Columns, type CsvFile, fileName, filterWords, inWords, toCsv } from '../../core/csv';
import type { Context } from '../projects/access';
import { timeZoneOf } from '../tasks/repository';
import { today } from '../tasks/service';
import { listEvents } from './service';

/** Their reason is what the second person wrote about a retest, and that never leaves in a file. */
const aboutRetests = ['finding.fix_confirmed', 'finding.fix_sent_back'];

const changesOf = ({ changes }: AuditEvent) =>
  Object.entries(changes)
    .map(([field, { from, to }]) =>
      // Long texts are stored without their old and new value.
      from === null && to === null
        ? `${field} changed`
        : `${field} from ${from ?? 'nothing'} to ${to ?? 'nothing'}`,
    )
    .join(', ');

/** The action is its fixed name, such as "task.updated", so that files of different years compare. */
const columnsIn = (timeZone: string): Columns<AuditEvent> => {
  // Swedish writes times as YYYY-MM-DD hh:mm:ss.
  const local = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    dateStyle: 'short',
    timeStyle: 'medium',
  });
  return {
    [`Time (${timeZone})`]: ({ at }) => local.format(new Date(at)),
    'Time (UTC)': ({ at }) => at,
    Who: ({ actor }) => actor,
    'Now called': ({ actorNow }) => actorNow,
    Action: ({ action }) => action,
    'Kind of record': ({ record }) => inWords(record.kind),
    Number: ({ record }) => (record.number === null ? null : `SD-${record.number}`),
    Record: ({ record }) => record.name,
    Project: ({ record }) => record.project?.name ?? null,
    Changes: changesOf,
    Reason: ({ action, reason }) =>
      reason && aboutRetests.includes(action) ? '(notes of a retest, left out)' : reason,
    'Id of the event': ({ id }) => id,
  };
};

/** The rows come from the list itself, so a file never holds more than the page. */
export async function exportEvents(
  c: Context,
  query: QueryOf<typeof audit.export>,
): Promise<CsvFile> {
  const columns = columnsIn(await timeZoneOf(c.tenant, c.organization.id));
  const file = await toCsv(columns, async (page) => {
    const { events: rows, next } = await listEvents(c, { ...query, ...page });
    return { rows, next };
  });
  await c.audit({
    action: 'organization.audit_exported',
    recordType: 'organization',
    recordId: c.organization.id,
    changes: { rows: { from: null, to: String(file.rows) }, ...filterWords(query) },
  });
  return { ...file, name: fileName('audit-trail', c.organization.slug, await today(c), file) };
}
