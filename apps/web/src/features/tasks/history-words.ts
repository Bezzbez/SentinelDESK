import { Day, Priority, TaskStatus, type HistoryEvent } from '@sentineldesk/contracts';
import { dayText } from '@/lib/days';
import { priorityName, taskStatusName } from '@/lib/words';

const fieldName: Record<string, string> = {
  title: 'the title',
  owner: 'the owner',
  priority: 'the priority',
  status: 'the status',
  startsOn: 'the start date',
  endsOn: 'the end date',
};
const actions: Record<string, string> = {
  'task.created': 'created the task',
  'comment.added': 'added a comment',
  'comment.edited': 'edited a comment',
  'comment.deleted': 'deleted a comment',
};
const list = new Intl.ListFormat('en-GB');

function valueText(field: string, value: string): string {
  if (field === 'status') return named(TaskStatus.safeParse(value).data, taskStatusName, value);
  if (field === 'priority') return named(Priority.safeParse(value).data, priorityName, value);
  if (field.endsWith('On') && Day.safeParse(value).success) return dayText(value);
  return field === 'title' ? `“${value}”` : value;
}
const named = <Key extends string>(
  key: Key | undefined,
  names: Record<Key, string>,
  other: string,
) => (key ? names[key] : other);

/** What happened, as the rest of a sentence that starts with a name. */
export function historyWords({ action, changes }: HistoryEvent): string {
  const known = actions[action];
  if (known) return known;
  const parts = Object.entries(changes).map(([field, { from, to }]) => {
    const name = fieldName[field] ?? `the ${field}`;
    if (from === null || to === null) return name;
    return `${name} from ${valueText(field, from)} to ${valueText(field, to)}`;
  });
  return `changed ${parts.length ? list.format(parts) : 'the task'}`;
}
