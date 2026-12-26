import type { Finding, findings, QueryOf } from '@sentineldesk/contracts';
import { type Columns, type CsvFile, fileName, filterWords, inWords, toCsv } from '../../core/csv';
import type { Context } from '../projects/access';
import { today } from '../tasks/service';
import { listFindings } from './service';

/** Evidence, descriptions and what retests say are left out: a file can be passed on to anyone. */
const columns: Columns<Finding> = {
  Number: ({ number }) => `SD-${number}`,
  Finding: ({ title }) => title,
  Severity: ({ severity }) => inWords(severity),
  Status: ({ status, awaitsConfirmation }) => (awaitsConfirmation ? 'To confirm' : inWords(status)),
  Owner: ({ owner }) => owner.name,
  Due: ({ dueOn }) => dueOn,
  Overdue: ({ overdue }) => (overdue ? 'Yes' : 'No'),
  System: ({ system }) => system.name,
  Assessment: ({ assessment }) => assessment?.name ?? null,
  'Fixed by': ({ task, planned }) =>
    task ? task.title : planned ? "In a project that you can't see" : 'No task',
  Project: ({ task }) => task?.project.name ?? null,
  'Task ends': ({ task }) => task?.endsOn ?? null,
  'Days short': ({ daysShort }) => daysShort,
};

/** The rows come from the list itself, so a file never holds more than the page. */
export async function exportFindings(
  c: Context,
  query: QueryOf<typeof findings.export>,
): Promise<CsvFile> {
  const file = await toCsv(columns, async (page) => {
    const { findings: rows, next } = await listFindings(c, { ...query, ...page });
    return { rows, next };
  });
  await c.audit({
    action: 'organization.findings_exported',
    recordType: 'organization',
    recordId: c.organization.id,
    changes: { rows: { from: null, to: String(file.rows) }, ...filterWords(query) },
  });
  return { ...file, name: fileName('findings', c.organization.slug, await today(c), file) };
}
