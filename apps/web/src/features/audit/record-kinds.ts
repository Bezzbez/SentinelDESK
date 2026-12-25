import { RecordKind, type Role } from '@sentineldesk/contracts';

const names: Record<RecordKind, string> = {
  organization: 'Organization',
  member: 'Member',
  invitation: 'Invitation',
  team: 'Team',
  project: 'Project',
  task: 'Task',
};

/** Events are kept for ever, so a kind can be one that this page does not know. */
export const recordKindName = (kind: string): string => {
  const known = RecordKind.safeParse(kind).data;
  return known ? names[known] : kind;
};

/** Managers see the events of projects and nothing else: docs/decisions.md, D33. */
export const kindsFor = (role: Role): readonly RecordKind[] =>
  role === 'manager' ? ['project', 'task'] : RecordKind.options;
