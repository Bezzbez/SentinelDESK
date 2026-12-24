import type { Role } from '@sentineldesk/contracts';

/** docs/permissions.md in code. A route names one of these, or it does not start. */
const matrix = {
  'organization.read': ['admin', 'manager', 'member'],
  'organization.update': ['admin'],
  'member.list': ['admin', 'manager', 'member'],
  'member.details': ['admin', 'manager'],
  'member.manage': ['admin'],
  'invitation.manage': ['admin'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof matrix;
export const permissions = Object.keys(matrix) as Permission[];
export const can = (role: Role, permission: Permission) =>
  (matrix[permission] as readonly Role[]).includes(role);
