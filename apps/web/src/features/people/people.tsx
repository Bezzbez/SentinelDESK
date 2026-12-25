'use client';

import { useQuery } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { Button } from '@/components/ui/button';
import { useOrganization } from '../shell/organization';
import { InviteDialog } from './invite-dialog';
import { Invitations } from './invitations';
import { Members } from './members';
import { PeopleHeader } from './people-header';
import { membersQuery } from './queries';

export function People() {
  const organization = useOrganization();
  const admin = organization.role === 'admin';
  const members = useQuery(membersQuery(organization.slug));
  const [inviting, setInviting] = useState(false);
  const inviteButton = useRef<HTMLButtonElement>(null);

  // The list of members arrives later and would push a linked section out of sight.
  const loaded = members.isSuccess;
  useEffect(() => {
    if (loaded && window.location.hash === '#invitations')
      document.getElementById('invitations')?.scrollIntoView();
  }, [loaded]);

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

      {members.data ? (
        <Members members={members.data.members} />
      ) : members.isError ? (
        <LoadProblem failure={members.error} retry={members.refetch} />
      ) : (
        <Loading what="Loading people" />
      )}
      {admin && <Invitations />}
      {inviting && <InviteDialog opener={inviteButton} onClose={() => setInviting(false)} />}
    </div>
  );
}
