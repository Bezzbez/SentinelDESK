'use client';

import { auth, type ResponseOf } from '@sentineldesk/contracts';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { call } from '@/lib/api';
import { withArticle } from '@/lib/format';
import { inCookie, takeNote } from '@/lib/kept-invitation';
import { useLinkToken } from '@/lib/link-token';
import { DoorLink } from './door-link';
import { JoinAsMember } from './join-as-member';
import { JoinAsNewPerson } from './join-as-new-person';

export type OpenedInvitation = ResponseOf<typeof auth.openInvitation>;
/** What accepts it: the token from the address, or the number of the one in the cookie. */
export type InvitationLink = { token: string } | { id: string };

export function InvitationPage() {
  const token = useLinkToken(takeNote);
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
  const kept = token === inCookie;
  const invitation = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => call(auth.openInvitation, { body: kept ? {} : { token } }),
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

  const { id, organization, email, role, hasAccount, admins } = invitation.data;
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
      <Admins admins={admins} asAdmin={role === 'admin'} />
      <Join link={kept ? { id } : { token }} invitation={invitation.data} />
    </div>
  );
}

interface AdminsProps {
  admins: OpenedInvitation['admins'];
  /** Whether this person is invited as one. */
  asAdmin: boolean;
}

/** Who can see and change what they do there, so they can judge it before joining. */
function Admins({ admins, asAdmin }: AdminsProps) {
  return (
    <section
      aria-labelledby="admins"
      className="grid gap-2 rounded-xl border border-line bg-panel px-5 py-4"
    >
      <h2 id="admins" className="font-medium">
        {admins.length ? 'Who runs this organization' : 'This organization has no admin yet'}
      </h2>
      {admins.length ? (
        <>
          <ul className="grid gap-2">
            {admins.map(({ name, email }) => (
              <li key={email} className="leading-snug wrap-anywhere">
                {name}
                <span className="block text-sm text-soft">{email}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-soft">Join only if you know who they are.</p>
        </>
      ) : (
        <p className="text-soft">
          {asAdmin
            ? 'You would be the first. You decide who else gets in.'
            : 'Ask the person who invited you who runs it before you join.'}
        </p>
      )}
    </section>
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
