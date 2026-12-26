import type { QueryOf, Task, tasks } from '@sentineldesk/contracts';
import { type Columns, type CsvFile, fileName, filterWords, inWords, toCsv } from '../../core/csv';
import type { Context } from '../projects/access';
import { listTasks, statusNames, today } from './service';

const columns: Columns<Task> = {
  Task: ({ title }) => title,
  Project: ({ project }) => project.name,
  Owner: ({ owner }) => owner.name,
  Status: ({ status }) => statusNames[status],
  Priority: ({ priority }) => inWords(priority),
  Starts: ({ startsOn }) => startsOn,
  Ends: ({ endsOn }) => endsOn,
  Late: ({ late }) => (late ? 'Yes' : 'No'),
  'Open findings': ({ findings }) => findings.open,
  'Most severe finding': ({ findings }) => findings.worst && inWords(findings.worst),
  'Finding due before the end': ({ findings }) => findings.conflictOn,
};

/** The rows come from the list itself, so a file never holds more than the page. */
export async function exportTasks(
  c: Context,
  query: QueryOf<typeof tasks.export>,
): Promise<CsvFile> {
  const file = await toCsv(columns, async (page) => {
    const { tasks: rows, next } = await listTasks(c, { ...query, ...page });
    return { rows, next };
  });
  await c.audit({
    action: 'organization.tasks_exported',
    recordType: 'organization',
    recordId: c.organization.id,
    changes: { rows: { from: null, to: String(file.rows) }, ...filterWords(query) },
  });
  return { ...file, name: fileName('tasks', c.organization.slug, await today(c), file) };
}
