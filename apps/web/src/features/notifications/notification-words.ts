import { dueSoonDays, type Notification } from '@sentineldesk/contracts';
import { dayNumber } from '@/lib/days';

/**
 * Why someone is told about a task. A reminder speaks about the task as it is now: it must not
 * call a task late that was finished or moved since.
 */
export function notificationWords(
  { kind, actor, task }: Pick<Notification, 'kind' | 'actor' | 'task'>,
  today: string | undefined,
): string {
  if (kind === 'assigned') return actor ? `${actor} assigned this to you` : 'Assigned to you';
  if (kind === 'comment') return `${actor ?? 'Someone'} commented`;

  if (task.status === 'done') return 'Reminder: this task is done now';
  if (task.project.status !== 'active') return 'Reminder: this project has ended';
  if (task.late) return 'Late';
  if (today && dayNumber(task.endsOn) - dayNumber(today) <= dueSoonDays) return 'Ends soon';
  if (!today) return 'Reminder';
  return kind === 'late' ? 'Reminder: no longer late' : 'Reminder: no longer ending soon';
}
