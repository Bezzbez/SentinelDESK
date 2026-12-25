'use client';

import { TaskStatus, type Task } from '@sentineldesk/contracts';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { count, taskStatusName } from '@/lib/words';
import { useOrganization } from '../shell/organization';
import { canMove, movesFrom, useMoveTask } from './moves';

/** Where the task is, and the steps it can take from there. */
export function StatusSteps({ task }: { task: Task }) {
  const organization = useOrganization();
  const { move, moving, problem } = useMoveTask();
  const waits = task.status === 'in_review' && task.findings.open > 0;
  const place = TaskStatus.options.indexOf(task.status);

  return (
    <section aria-label="Status" className="lit grid gap-5 rounded-xl p-5">
      <ol className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
        {TaskStatus.options.map((status, index) => (
          <li
            key={status}
            aria-current={index === place ? 'step' : undefined}
            className="border-t-3 border-field pt-2 text-sm text-soft aria-[current]:font-semibold aria-[current]:text-ink data-reached:border-blue"
            data-reached={index <= place || undefined}
          >
            {taskStatusName[status]}
          </li>
        ))}
      </ol>
      <Problem>{problem}</Problem>
      {waits && (
        <p>
          This task fixes {count(task.findings.open, 'open finding')}. It can be marked as done once{' '}
          {task.findings.open === 1 ? 'that is' : 'they are'} closed.
        </p>
      )}
      {canMove(task, organization) ? (
        <div className="flex flex-wrap gap-3">
          {movesFrom(task).map(({ to, name }, index) => (
            <Button
              // By place, so that focus stays on the button when the task has moved.
              key={index}
              look={index === 0 && task.status !== 'done' && !waits ? 'main' : 'quiet'}
              busy={Boolean(moving)}
              onClick={() => move({ task, to })}
            >
              {name}
            </Button>
          ))}
        </div>
      ) : (
        task.project.status === 'active' && (
          <p className="text-sm text-soft">
            Only {task.owner.name}, a manager or an admin can move this task.
          </p>
        )
      )}
    </section>
  );
}
