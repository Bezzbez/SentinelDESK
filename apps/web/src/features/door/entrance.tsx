'use client';

import type { Me } from '@sentineldesk/contracts';
import { useEffect, useState } from 'react';
import { Go } from '@/components/go';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { keptPlace } from '@/lib/kept-place';
import { notedInvitation } from '@/lib/kept-invitation';
import { homeFor, useSignOut, useVisitor } from '@/lib/session';
import { DoorLink } from './door-link';

/** The address "/": sends everyone to where they belong. */
export function Entrance() {
  const me = useVisitor();
  const [invited, setInvited] = useState<boolean>();
  useEffect(() => setInvited(notedInvitation() !== null), []);

  if (me.isPending || invited === undefined) return <Loading what="Opening your workspace" />;
  if (me.isError) {
    if (me.error.status === 401) return <Go to="/sign-in" />;
    return <LoadProblem failure={me.error} retry={me.refetch} />;
  }
  if (me.data.stage === 'full' && invited) return <Go to="/invitation" />;
  const home = (me.data.stage === 'full' && keptPlace(me.data)) || homeFor(me.data);
  return home ? <Go to={home} /> : <NoOrganization me={me.data} />;
}

function NoOrganization({ me }: { me: Me }) {
  const signOut = useSignOut();
  return (
    <div className="grid gap-4">
      <PageTitle takeFocus>You&apos;re not in an organization yet</PageTitle>
      <p className="text-soft">
        You are signed in as <b className="font-medium text-ink">{me.user.email}</b>, but no
        organization lists you as an active member.
      </p>
      <p className="text-soft">
        Ask an admin to invite this email address, then open the link in the email. If you used to
        have access, ask them whether your membership was suspended.
      </p>
      <Problem>{signOut.error?.message}</Problem>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Button look="quiet" busy={signOut.isPending} onClick={() => signOut.mutate()}>
          Sign out
        </Button>
        <DoorLink href="/account">Your account</DoorLink>
      </div>
    </div>
  );
}
