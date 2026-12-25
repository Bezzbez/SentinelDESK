import type { Role } from '@sentineldesk/contracts';

/** docs/permissions.md in code. A route names one of these, or it does not start. */
const matrix = {
  'organization.read': ['admin', 'manager', 'member'],
  'organization.update': ['admin'],
  // The last admin and people who still own work are refused later: modules/organizations.
  'organization.leave': ['admin', 'manager', 'member'],
  'member.list': ['admin', 'manager', 'member'],
  'member.details': ['admin', 'manager'],
  'member.manage': ['admin'],
  'invitation.manage': ['admin'],
  // A manager may change only the teams they belong to: modules/teams.
  'team.list': ['admin', 'manager', 'member'],
  'team.manage': ['admin', 'manager'],
  // For the records below, seeing the project comes first: modules/projects/access.ts.
  'project.read': ['admin', 'manager', 'member'],
  'project.create': ['admin', 'manager'],
  'project.manage': ['admin', 'manager'],
  'task.read': ['admin', 'manager', 'member'],
  'task.manage': ['admin', 'manager'],
  'comment.write': ['admin', 'manager', 'member'],
  // Seeing the finding or the assessment comes first, and R5 may still refuse: modules/links.
  'finding.read': ['admin', 'manager', 'member'],
  'finding.manage': ['admin', 'manager'],
  'assessment.read': ['admin', 'manager', 'member'],
  'assessment.manage': ['admin', 'manager'],
  'system.manage': ['admin', 'manager'],
  // Everyone has these. What is in them depends on the person:
  // modules/{audit,notifications,home,search}.
  'audit.read': ['admin', 'manager', 'member'],
  'audit.export': ['admin'],
  'notification.own': ['admin', 'manager', 'member'],
  'home.read': ['admin', 'manager', 'member'],
  'search.use': ['admin', 'manager', 'member'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof matrix;
export const permissions = Object.keys(matrix) as Permission[];
export const can = (role: Role, permission: Permission) =>
  (matrix[permission] as readonly Role[]).includes(role);
