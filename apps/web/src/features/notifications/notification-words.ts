import { dueSoonDays, findingDueSoonDays, type Notification } from '@sentineldesk/contracts';
import { dayNumber } from '@/lib/days';

/**
 * Why someone is told about a task or finding. A reminder speaks about it as it is now: it must not
 * call something late that was finished or moved since.
 */
export function notificationWords(
  { kind, actor, task, finding }: Pick<Notification, 'kind' | 'actor' | 'task' | 'finding'>,
  today: string | undefined,
): string {
  if (kind === 'assigned') return actor ? `${actor} assigned this to you` : 'Assigned to you';
  if (kind === 'comment') return `${actor ?? 'Someone'} commented`;

  const who = actor ?? 'Someone';
  if (kind === 'finding_assigned') return `${who} gave this finding to you`;
  // Only while it still waits: someone else may have done it.
  if (kind === 'retest_wanted')
    return finding?.status === 'retest'
      ? `${who} asks for a retest`
      : `${who} asked for a retest, and it no longer waits for one`;
  if (kind === 'retest_failed') return `${who} retested the fix: it failed`;
  if (kind === 'confirmation_wanted')
    return finding?.awaitsConfirmation
      ? `${who} retested a critical fix: please confirm it`
      : `${who} asked you to confirm a fix, and it no longer waits for that`;
  if (kind === 'fix_sent_back') return `${who} did not confirm the fix`;
  if (kind === 'finding_closed') return `${who} closed this finding`;
  if (kind === 'finding_reopened') return `${who} reopened this finding`;
  if (kind === 'finding_due_soon' || kind === 'finding_overdue') {
    if (!finding) return 'Reminder';
    if (finding.status === 'closed') return 'Reminder: this finding is closed now';
    if (finding.overdue) return 'Overdue';
    if (!today) return 'Reminder';
    if (dayNumber(finding.dueOn) - dayNumber(today) <= findingDueSoonDays) return 'Due soon';
    return kind === 'finding_overdue'
      ? 'Reminder: no longer overdue'
      : 'Reminder: no longer due soon';
  }

  if (!task) return 'Reminder';
  if (task.status === 'done') return 'Reminder: this task is done now';
  if (task.project.status !== 'active') return 'Reminder: this project has ended';
  if (task.late) return 'Late';
  if (today && dayNumber(task.endsOn) - dayNumber(today) <= dueSoonDays) return 'Ends soon';
  if (!today) return 'Reminder';
  return kind === 'late' ? 'Reminder: no longer late' : 'Reminder: no longer ending soon';
}
