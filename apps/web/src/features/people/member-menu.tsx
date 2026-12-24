'use client';

import type { Member } from '@sentineldesk/contracts';
import { CirclePause, CirclePlay, LogOut, UserCog } from 'lucide-react';
import { RowMenu } from '@/components/row-menu';
import type { MemberAction } from './member-dialog';

const details = {
  role: { name: 'Change role', Icon: UserCog },
  sessions: { name: 'End sessions', Icon: LogOut },
  suspend: { name: 'Suspend', Icon: CirclePause },
  restore: { name: 'Restore', Icon: CirclePlay },
};

interface Props {
  member: Member;
  onAction: (action: MemberAction, trigger: HTMLElement | null) => void;
}

export function MemberMenu({ member, onAction }: Props) {
  const possible: MemberAction[] =
    member.status === 'suspended' ? ['restore'] : ['role', 'sessions', 'suspend'];
  return (
    <RowMenu
      label={`Actions for ${member.name}`}
      possible={possible}
      details={details}
      onAction={onAction}
    />
  );
}
