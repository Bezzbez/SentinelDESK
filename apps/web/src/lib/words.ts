import type {
  AssessmentStatus,
  ClosureKind,
  Environment,
  Finding,
  FindingStatus,
  Priority,
  ProjectStatus,
  Severity,
  SystemKind,
  TaskStatus,
} from '@sentineldesk/contracts';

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

export const severityName: Record<Severity, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};
export const findingStatusName: Record<FindingStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  retest: 'Retest',
  closed: 'Closed',
};
/** The status in a list. A passed retest that still waits for the second person says so. */
export const findingStatus = ({
  status,
  awaitsConfirmation,
}: Pick<Finding, 'status' | 'awaitsConfirmation'>) =>
  awaitsConfirmation ? 'To confirm' : findingStatusName[status];
export const closureName: Record<ClosureKind, string> = {
  false_alarm: 'False alarm',
  duplicate: 'Duplicate',
  accepted_risk: 'Accepted risk',
};
export const assessmentStatusName: Record<AssessmentStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  completed: 'Completed',
};
export const systemKindName: Record<SystemKind, string> = {
  web: 'Web app',
  api: 'API',
  service: 'Service',
  mobile: 'Mobile app',
  infrastructure: 'Infrastructure',
  other: 'Other',
};
export const environmentName: Record<Environment, string> = {
  production: 'Production',
  staging: 'Staging',
  test: 'Test',
};

/** How people talk about a finding: SD-4821. */
export const sd = (number: number) => `SD-${number}`;

/** The word that goes with a number: "task" for 1, "tasks" for the others. */
export const noun = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);
/** "1 task", "3 tasks" or "2 people". */
export const count = (n: number, one: string, many?: string) =>
  `${n.toLocaleString('en-GB')} ${noun(n, one, many)}`;

/** R8: how long after its due date a finding would be fixed. */
export const tooLate = (days: number) => `${count(days, 'day')} too late`;

/** When a step was refused because the record is not what the page showed. */
export const clashWords = (what: string) =>
  `Someone else changed this ${what} first. You now see it as it is. Check it, then try again.`;
