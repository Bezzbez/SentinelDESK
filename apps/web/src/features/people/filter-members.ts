import type { Member, Role } from '@sentineldesk/contracts';
import { matchesWords } from '@/lib/match-words';

export type RoleFilter = Role | 'all';

/** Searches the name and, when visible, the email. */
export const filterMembers = (members: Member[], search: string, role: RoleFilter): Member[] =>
  members.filter(
    (member) =>
      (role === 'all' || member.role === role) &&
      matchesWords(`${member.name} ${member.email ?? ''}`, search),
  );
