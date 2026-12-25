import { z } from 'zod';
import { Slug } from './common';
import { endpoint } from './endpoint';
import { Task } from './work';

/** Tasks in active projects the person can see. Each number is what the task list shows for it. */
const TaskNumbers = z.strictObject({ unfinished: z.int(), late: z.int(), dueSoon: z.int() });
export type TaskNumbers = z.infer<typeof TaskNumbers>;

export const Home = z.strictObject({
  /** The tasks this person owns. */
  mine: TaskNumbers,
  /** Null for members, whose page is about their own work. */
  projects: z.strictObject({ active: z.int(), atRisk: z.int(), tasks: TaskNumbers }).nullable(),
  /** For admins only. */
  people: z
    .strictObject({ active: z.int(), suspended: z.int(), openInvitations: z.int() })
    .nullable(),
  /**
   * "Needs attention today": late tasks, the oldest end date first. A member's own, or those of
   * every project the person can see. At most 10 of `total`.
   */
  attention: z.strictObject({ total: z.int(), tasks: z.array(Task) }),
  /** This person's unfinished tasks that are not late, the first to end first. At most 5. */
  next: z.array(Task),
});
export type Home = z.infer<typeof Home>;

export const home = {
  get: endpoint({
    method: 'GET',
    path: '/orgs/:org/home',
    params: z.strictObject({ org: Slug }),
    response: Home,
  }),
};
