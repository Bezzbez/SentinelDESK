'use client';

import { auth } from '@sentineldesk/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { call } from '@/lib/api';
import { noteInvitation } from '@/lib/kept-invitation';
import { homePath, stagePath } from '@/lib/paths';
import { meQuery, useSignOut, useVisitor } from '@/lib/session';
import type { InvitationLink, OpenedInvitation } from './invitation';

interface Props {
  link: InvitationLink;
  invitation: OpenedInvitation;
}

/** For someone who has an account: they sign in as the invited email first. */
export function JoinAsMember({ link, invitation: { email, organization } }: Props) {
  const router = useRouter();
  const me = useVisitor();

  if (me.isPending) return <Loading what="Checking who is signed in" />;
  if (me.isError && me.error.status !== 401)
    return <LoadProblem failure={me.error} retry={me.refetch} />;

  if (me.data && me.data.user.email !== email)
    return <SwitchAccount signedInAs={me.data.user.email} email={email} />;
  if (me.data?.stage === 'full') return <Accept link={link} organization={organization} />;

  const next = me.data ? stagePath[me.data.stage] : '/sign-in';
  return (
    <div className="grid gap-4">
      <p>You already have an account. Sign in, and you will come back here to join.</p>
      <Button
        onClick={() => {
          noteInvitation();
          router.push(next);
        }}
      >
        Sign in to join
      </Button>
    </div>
  );
}

function Accept({ link, organization }: { link: InvitationLink; organization: string }) {
  const router = useRouter();
  const client = useQueryClient();
  const accept = useMutation({
    mutationFn: () => call(auth.acceptInvitation, { body: link }),
    onSuccess: ({ slug }) => {
      client.removeQueries(meQuery);
      router.replace(homePath(slug));
    },
    // The session ended or belongs to someone else by now: look again at who is signed in.
    onError: ({ code }) => {
      if (code === 'SIGN_IN_TO_ACCEPT') void client.resetQueries(meQuery);
    },
  });
  return (
    <div className="grid gap-4">
      <Problem>{accept.error?.message}</Problem>
      <Button busy={accept.isPending} onClick={() => accept.mutate()}>
        <span className="min-w-0 py-2 wrap-anywhere">Join {organization}</span>
      </Button>
    </div>
  );
}

interface SwitchProps {
  signedInAs: string;
  email: string;
}

function SwitchAccount({ signedInAs, email }: SwitchProps) {
  const signOut = useSignOut({ switching: true });
  return (
    <div className="grid gap-4">
      <p>
        You are signed in as <b className="font-medium wrap-anywhere">{signedInAs}</b>. This
        invitation is for <b className="font-medium wrap-anywhere">{email}</b>.
      </p>
      <Problem>{signOut.error?.message}</Problem>
      <Button busy={signOut.isPending} onClick={() => signOut.mutate()}>
        Sign out and switch
      </Button>
    </div>
  );
}
