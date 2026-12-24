'use client';

import { auth, type ResponseOf } from '@sentineldesk/contracts';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { call } from '@/lib/api';
import { withArticle } from '@/lib/format';
import { takeKeptToken } from '@/lib/kept-invitation';
import { useLinkToken } from '@/lib/link-token';
import { DoorLink } from './door-link';
import { JoinAsMember } from './join-as-member';
import { JoinAsNewPerson } from './join-as-new-person';

export type OpenedInvitation = ResponseOf<typeof auth.openInvitation>;

export function InvitationPage() {
  const token = useLinkToken(takeKeptToken);
  if (token === undefined) return <Loading what="Opening your invitation" />;
  if (token === null)
    return (
      <Unusable>
        Part of the address is missing, or the page was reloaded. Open the link from the email
        again.
      </Unusable>
    );
  return <Invitation key={token} token={token} />;
}

function Invitation({ token }: { token: string }) {
  const invitation = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => call(auth.openInvitation, { body: { token } }),
    staleTime: Infinity,
    gcTime: 0,
    meta: { visitor: true },
  });

  if (invitation.isPending) return <Loading what="Opening your invitation" />;
  if (invitation.isError) {
    const { status, message } = invitation.error;
    if (status === 0 || status === 429 || status >= 500)
      return <LoadProblem failure={invitation.error} retry={invitation.refetch} />;
    return <Unusable>{message}</Unusable>;
  }

  const { organization, email, role, hasAccount } = invitation.data;
  const Join = hasAccount ? JoinAsMember : JoinAsNewPerson;
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <PageTitle takeFocus className="wrap-anywhere">
          Join {organization}
        </PageTitle>
        <p className="text-soft">
          You are invited as {withArticle[role]}, with the email{' '}
          <b className="font-medium wrap-anywhere text-ink">{email}</b>.
        </p>
      </div>
      <Join token={token} invitation={invitation.data} />
    </div>
  );
}

function Unusable({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-4">
      <PageTitle takeFocus>This invitation can&apos;t be opened</PageTitle>
      <p className="text-soft">{children}</p>
      <DoorLink href="/sign-in">Go to sign in</DoorLink>
    </div>
  );
}
