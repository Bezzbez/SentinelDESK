'use client';

import { useQuery } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useRef, useState } from 'react';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { Button } from '@/components/ui/button';
import { useOrganization } from '../shell/organization';
import { InviteDialog } from './invite-dialog';
import { Invitations } from './invitations';
import { Members } from './members';
import { membersQuery } from './queries';

export function People() {
  const organization = useOrganization();
  const admin = organization.role === 'admin';
  const members = useQuery(membersQuery(organization.slug));
  const [inviting, setInviting] = useState(false);
  const inviteButton = useRef<HTMLButtonElement>(null);

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <PageTitle>People</PageTitle>
          <p className="mt-1 wrap-anywhere text-soft">Members of {organization.name}</p>
        </div>
        {admin && (
          <Button ref={inviteButton} onClick={() => setInviting(true)}>
            <UserPlus aria-hidden="true" className="size-5" />
            Invite someone
          </Button>
        )}
      </header>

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
