import type { Finding } from '@sentineldesk/contracts';
import { CalendarX2, CircleDashed, Clock } from 'lucide-react';
import Link from 'next/link';
import { Flag } from '@/components/flag';
import { NotActive } from '@/components/suspended';
import { dayText } from '@/lib/days';
import { taskPath } from '@/lib/paths';
import { tooLate } from '@/lib/words';
import { useOrganization } from '@/lib/organization';

export function FindingOwner({ owner }: Pick<Finding, 'owner'>) {
  return (
    <span className="wrap-anywhere">
      {owner.name}
      {!owner.active && (
        <span className="block text-sm">
          <NotActive />
        </span>
      )}
    </span>
  );
}

/** The due date, and whether it has passed or cannot be kept (R8). */
export function Due({ finding: { dueOn, overdue, daysShort } }: { finding: Finding }) {
  return (
    <span className="flex flex-wrap gap-x-3">
      <span className="whitespace-nowrap">{dayText(dueOn)}</span>
      {overdue && <Flag Icon={Clock}>Overdue</Flag>}
      {daysShort !== null && <Flag Icon={CalendarX2}>Fix {tooLate(daysShort)}</Flag>}
    </span>
  );
}

export const NoTask = () => <Flag Icon={CircleDashed}>No task yet</Flag>;

/** The task that fixes it, as far as the reader may know. */
export function FixedBy({ finding: { task, planned, status } }: { finding: Finding }) {
  const { slug: org } = useOrganization();
  if (task)
    return (
      <span className="block leading-snug wrap-anywhere">
        <Link
          href={taskPath(org, task.id)}
          className="inline-flex min-h-11 pointer-fine:min-h-6 items-center font-medium transition-colors duration-fast hover:text-blue hover:underline"
        >
          {task.title}
        </Link>
        <span className="block text-sm text-soft">{task.project.name}</span>
      </span>
    );
  if (planned) return <span className="text-soft">A project that you can&apos;t see</span>;
  return status === 'closed' ? <span className="text-soft">None</span> : <NoTask />;
}
