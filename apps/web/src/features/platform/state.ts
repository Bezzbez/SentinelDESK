import type { PlatformOrganization } from '@sentineldesk/contracts';

export type State = 'waiting' | 'active' | 'suspended';
export type Action = 'invite' | 'suspend' | 'restore';

export function stateOf({ status, waitingForAdmin }: PlatformOrganization): State {
  if (status === 'suspended') return 'suspended';
  return waitingForAdmin ? 'waiting' : 'active';
}

/** Only what makes sense to offer. The API decides what is allowed. */
export const actionsIn: Record<State, readonly Action[]> = {
  waiting: ['invite', 'suspend'],
  active: ['suspend'],
  suspended: ['restore'],
};
