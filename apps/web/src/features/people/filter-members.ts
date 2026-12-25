import type { AccountStatus, Member, Role } from '@sentineldesk/contracts';
import type { z } from 'zod';
import { matchesWords } from '@/lib/match-words';

export type RoleFilter = Role | 'all';
export type StatusFilter = z.infer<typeof AccountStatus> | 'all';

/** Searches the name and, when visible, the email. */
export const filterMembers = (
  members: Member[],
  search: string,
  role: RoleFilter,
  status: StatusFilter = 'all',
): Member[] =>
  members.filter(
    (member) =>
      (role === 'all' || member.role === role) &&
      (status === 'all' || member.status === status) &&
      matchesWords(`${member.name} ${member.email ?? ''}`, search),
  );
