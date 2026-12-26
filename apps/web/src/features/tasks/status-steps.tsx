'use client';

import { TaskStatus, type Task } from '@sentineldesk/contracts';
import { Steps } from '@/components/steps';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { count, taskStatusName } from '@/lib/words';
import { useOrganization } from '@/lib/organization';
import { useOneStep } from '@/lib/use-one-step';
import { canMove, movesFrom, useMoveTask } from './moves';

/** Where the task is, and the steps it can take from there. */
export function StatusSteps({ task }: { task: Task }) {
  const organization = useOrganization();
  const { move, moving, problem } = useMoveTask();
  const { section, resting, step } = useOneStep(task.status);
  const waits = task.status === 'in_review' && task.findings.open > 0;

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-label="Status"
      className="lit grid gap-5 rounded-xl p-5"
    >
      <Steps steps={TaskStatus.options} names={taskStatusName} current={task.status} />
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
              resting={resting}
              onClick={() => step(() => move({ task, to }))}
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
