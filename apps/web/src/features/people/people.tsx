'use client';

import { UserPlus } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useOrganization } from '../shell/organization';
import { InviteDialog } from './invite-dialog';
import { Invitations } from './invitations';
import { Members } from './members';
import { PeopleHeader } from './people-header';

export function People() {
  const admin = useOrganization().role === 'admin';
  const [inviting, setInviting] = useState(false);
  const inviteButton = useRef<HTMLButtonElement>(null);
  return (
    <div className="grid gap-6">
      <PeopleHeader current="members">
        {admin && (
          <Button ref={inviteButton} onClick={() => setInviting(true)}>
            <UserPlus aria-hidden="true" className="size-5" />
            Invite someone
          </Button>
        )}
      </PeopleHeader>

      <Members />
      {admin && <Invitations />}
      {inviting && <InviteDialog opener={inviteButton} onClose={() => setInviting(false)} />}
    </div>
  );
}
