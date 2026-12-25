import type { Task } from '@sentineldesk/contracts';
import Link from 'next/link';
import { NoAccess } from '@/components/flag';
import { taskPath } from '@/lib/paths';
import { useOrganization } from '../shell/organization';
import { Ends } from '../tasks/task-parts';

interface Props {
  label: string;
  tasks: Task[];
  /** For lists that mix the tasks of several people. */
  withOwner?: boolean;
}

/** A short list of tasks. The whole table is on the tasks page. */
export function TaskRows({ label, tasks, withOwner }: Props) {
  const { slug: org } = useOrganization();
  return (
    <ul aria-label={label}>
      {tasks.map((task) => (
        <li
          key={task.id}
          className="grid gap-x-6 gap-y-1 px-5 py-2.5 not-first:border-t not-first:border-line sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
        >
          <div className="min-w-0">
            <Link
              href={taskPath(org, task.id)}
              className="flex min-h-11 items-center font-medium wrap-anywhere transition-colors duration-150 hover:text-blue hover:underline"
            >
              {task.title}
            </Link>
            <p className="text-sm wrap-anywhere text-soft">
              {task.project.name}
              {withOwner && `, owned by ${task.owner.name}`}
            </p>
            {withOwner && !task.owner.active && (
              <p className="text-sm">
                <NoAccess />
              </p>
            )}
          </div>
          <div className="flex gap-1.5 text-sm">
            <span className="text-soft">{task.late ? 'Ended' : 'Ends'}</span>
            <Ends task={task} />
          </div>
        </li>
      ))}
    </ul>
  );
}
