'use client';

import { organizations, type Member } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useAnnounce } from '@/components/announcer';
import { ConfirmDialog } from '@/components/confirm-dialog';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { useOrganization } from '@/lib/organization';
import { ChangeRoleDialog } from './change-role-dialog';
import { putMember, refreshMembers } from '@/queries/people';

export type MemberAction = 'role' | 'sessions' | 'suspend' | 'restore';

interface Props {
  member: Member;
  action: MemberAction;
  opener: FocusTarget;
  onClose: () => void;
}

export function MemberDialog({ member, action, opener, onClose }: Props) {
  const { slug: org, name: organization } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const params = { org, id: member.id };

  const shared = {
    opener,
    onClose,
    // The list may be out of date: that is the usual reason for a refusal.
    onFailure: () => void refreshMembers(client, org),
  };
  const done = (text: string) => (changed?: Member) => {
    if (changed) putMember(client, org, changed);
    announce(text);
  };

  switch (action) {
    case 'role':
      return <ChangeRoleDialog member={member} {...shared} />;
    case 'sessions':
      return (
        <ConfirmDialog
          title={`End ${member.name}'s sessions?`}
          action="End the sessions"
          send={() => call(organizations.endSessions, { params })}
          onDone={() => done(`${member.name} is signed out everywhere.`)()}
          {...shared}
        >
          <p>
            They are signed out on every device, at once. They can sign in again with their password
            and code.
          </p>
        </ConfirmDialog>
      );
    case 'suspend':
      return (
        <ConfirmDialog
          title={`Suspend ${member.name}?`}
          action="Suspend"
          held
          send={() => call(organizations.suspend, { params })}
          onDone={done(`${member.name} is suspended.`)}
          {...shared}
        >
          <p>They lose access to {organization} at once and are signed out.</p>
          <p>Nothing they did is deleted, and you can restore them later.</p>
        </ConfirmDialog>
      );
    case 'restore':
      return (
        <ConfirmDialog
          title={`Restore ${member.name}?`}
          action="Restore"
          look="main"
          send={() => call(organizations.restore, { params })}
          onDone={done(`${member.name} has access again.`)}
          {...shared}
        >
          <p>They get back the access to {organization} that their role gives.</p>
        </ConfirmDialog>
      );
  }
}
