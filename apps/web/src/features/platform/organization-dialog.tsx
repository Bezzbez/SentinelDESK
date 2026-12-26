'use client';

import { platform, type PlatformOrganization } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useAnnounce } from '@/components/announcer';
import { ConfirmDialog } from '@/components/confirm-dialog';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { meQuery } from '@/lib/session';
import { InviteAdminDialog } from './invite-admin-dialog';
import { putOrganization, refreshOrganizations } from './queries';
import type { Action } from './state';

interface Props {
  organization: PlatformOrganization;
  action: Action;
  opener: FocusTarget;
  onClose: () => void;
}

export function OrganizationDialog({ organization, action, opener, onClose }: Props) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const { id, name } = organization;

  const shared = {
    opener,
    onClose,
    // The list may be out of date: that is the usual reason for a refusal.
    onFailure: () => void refreshOrganizations(client),
  };
  const done = (text: string) => (changed: PlatformOrganization) => {
    putOrganization(client, changed);
    // The platform admin may be a member of it, and then their own list changes too.
    void client.invalidateQueries(meQuery);
    announce(text);
  };

  switch (action) {
    case 'invite':
      return <InviteAdminDialog organization={organization} {...shared} />;
    case 'suspend':
      return (
        <ConfirmDialog
          title={`Suspend ${name}?`}
          action="Suspend"
          held
          send={() => call(platform.suspend, { params: { id } })}
          onDone={done(`${name} is suspended.`)}
          {...shared}
        >
          <p>Nobody in it can open it until you restore it. This starts at once.</p>
          <p>Nothing is deleted.</p>
        </ConfirmDialog>
      );
    case 'restore':
      return (
        <ConfirmDialog
          title={`Restore ${name}?`}
          action="Restore"
          look="main"
          send={() => call(platform.restore, { params: { id } })}
          onDone={done(`${name} is open again.`)}
          {...shared}
        >
          <p>Its members can open it again, with everything as it was.</p>
        </ConfirmDialog>
      );
  }
}
