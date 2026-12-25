import { z } from 'zod';
import { Slug } from './common';
import { endpoint } from './endpoint';
import { AuditEvent } from './audit';
import { Finding } from './findings';
import { Project, Severity, Task } from './work';

/** Tasks in active projects the person can see. Each number is what the task list shows for it. */
const TaskNumbers = z.strictObject({ unfinished: z.int(), late: z.int(), dueSoon: z.int() });
export type TaskNumbers = z.infer<typeof TaskNumbers>;

/** `finding` is the most serious one that a late task fixes, or null. */
export const Attention = z.discriminatedUnion('why', [
  z.strictObject({ why: z.literal('critical'), finding: Finding }),
  z.strictObject({ why: z.literal('late'), task: Task, finding: Finding.nullable() }),
  z.strictObject({ why: z.literal('unplanned'), finding: Finding }),
  z.strictObject({ why: z.literal('retest'), finding: Finding }),
  /** An accepted risk whose review date has come. */
  z.strictObject({ why: z.literal('review'), finding: Finding }),
]);
export type Attention = z.infer<typeof Attention>;

export const Home = z.strictObject({
  /** The tasks this person owns. */
  mine: TaskNumbers,
  /** Null for members, whose page is about their own work. */
  projects: z
    .strictObject({ active: z.int(), blocked: z.int(), atRisk: z.int(), tasks: TaskNumbers })
    .nullable(),
  /** For admins only. */
  people: z
    .strictObject({ active: z.int(), suspended: z.int(), openInvitations: z.int() })
    .nullable(),
  /** Active projects the person can see: blocked ones, then those at risk, then others. At most 5. */
  progress: z.array(Project),
  /** The newest events of the audit trail, as far as the person may read it. At most 4. */
  recent: z.array(AuditEvent),
  /** Open findings the person can see, by severity. */
  findings: z.record(Severity, z.int()),
  /**
   * "Needs attention today", in the order of docs/product-spec.md. Each thing appears once, and
   * at most 10 of `total` are here.
   */
  attention: z.strictObject({ total: z.int(), items: z.array(Attention) }),
  /** Findings that are due before their task ends. At most 5 of `total`. */
  conflicts: z.strictObject({ total: z.int(), findings: z.array(Finding) }),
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
