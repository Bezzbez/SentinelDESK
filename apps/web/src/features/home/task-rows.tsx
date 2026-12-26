import type { Task } from '@sentineldesk/contracts';
import Link from 'next/link';
import { NoAccess } from '@/components/flag';
import { taskPath } from '@/lib/paths';
import { useOrganization } from '@/lib/organization';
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
        <li key={task.id} className="flex flex-wrap items-center gap-x-6 gap-y-0.5 px-3 py-2">
          <div className="min-w-0 flex-[1_1_9rem]">
            <Link
              href={taskPath(org, task.id)}
              className="flex min-h-11 items-center font-medium pointer-fine:min-h-7 wrap-anywhere transition-colors duration-fast hover:text-blue hover:underline"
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
