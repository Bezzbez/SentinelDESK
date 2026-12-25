import type { Priority, ProjectStatus, TaskStatus } from '@sentineldesk/contracts';

export const projectStatusName: Record<ProjectStatus, string> = {
  active: 'Active',
  completed: 'Completed',
  archived: 'Archived',
};
export const taskStatusName: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  in_review: 'In review',
  done: 'Done',
};
export const priorityName: Record<Priority, string> = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
  urgent: 'Urgent',
};

/** The word that goes with a number: "task" for 1, "tasks" for the others. */
export const noun = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);
/** "1 task", "3 tasks" or "2 people". */
export const count = (n: number, one: string, many?: string) => `${n} ${noun(n, one, many)}`;
