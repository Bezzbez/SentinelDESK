import { nextStatuses, tasks, type Task, type TaskStatus } from '@sentineldesk/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAnnounce } from '@/components/announcer';
import { call } from '@/lib/api';
import { clash } from '@/lib/use-api-form';
import { taskStatusName } from '@/lib/words';
import { refreshWork } from '../projects/queries';
import { useOrganization, type MyOrganization } from '../shell/organization';
import { putTask } from './queries';

/** Only decides what to offer. The API decides what is allowed. */
export const canMove = (task: Task, { role, membershipId }: MyOrganization) =>
  task.project.status === 'active' && (role !== 'member' || task.owner.id === membershipId);

const forward: Record<TaskStatus, string> = {
  todo: 'Start the task',
  in_progress: 'Send to review',
  in_review: 'Mark as done',
  done: 'Reopen the task',
};

/** The steps the API accepts from here, the forward one first. */
export const movesFrom = ({ status, findings }: Pick<Task, 'status' | 'findings'>) =>
  nextStatuses[status]
    .map((to) => ({
      to,
      // The first one goes forward.
      name: to === nextStatuses[status][0] ? forward[status] : `Move back to ${taskStatusName[to]}`,
    }))
    // R3: a task waits for the findings it fixes.
    .filter(({ to }) => to !== 'done' || !findings.open);

export function useMoveTask() {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const { mutate, mutateAsync, isPending, variables, error } = useMutation({
    mutationFn: ({ task, to }: { task: Task; to: TaskStatus }) =>
      call(tasks.changeStatus, {
        params: { org, id: task.id },
        body: { status: to, version: task.version },
      }),
    onSuccess: (changed) => {
      putTask(client, org, changed);
      announce(`Moved to ${taskStatusName[changed.status]}: ${changed.title}`);
    },
    // Shows the task as it is now: being out of date is the usual reason for a refusal.
    onError: () => void refreshWork(client, org),
  });
  return {
    move: mutate,
    /** Also tells its caller how it went. */
    moveAndWait: mutateAsync,
    moving: isPending ? variables.task.id : undefined,
    problem:
      error?.code === clash
        ? 'Someone else changed this task first. You now see it as it is. Check it, then try again.'
        : error?.message,
  };
}
