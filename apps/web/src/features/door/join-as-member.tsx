'use client';

import { auth } from '@sentineldesk/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { call } from '@/lib/api';
import { keepInvitation } from '@/lib/kept-invitation';
import { projectsPath, stagePath } from '@/lib/paths';
import { meQuery, useSignOut, useVisitor } from '@/lib/session';
import type { OpenedInvitation } from './invitation';

interface Props {
  token: string;
  invitation: OpenedInvitation;
}

/** For someone who has an account: they sign in as the invited email first. */
export function JoinAsMember({ token, invitation: { email, organization } }: Props) {
  const router = useRouter();
  const me = useVisitor();
  const keep = () => keepInvitation(token, email);

  if (me.isPending) return <Loading what="Checking who is signed in" />;
  if (me.isError && me.error.status !== 401)
    return <LoadProblem failure={me.error} retry={me.refetch} />;

  if (me.data && me.data.user.email !== email)
    return <SwitchAccount signedInAs={me.data.user.email} email={email} onLeft={keep} />;
  if (me.data?.stage === 'full') return <Accept token={token} organization={organization} />;

  const next = me.data ? stagePath[me.data.stage] : '/sign-in';
  return (
    <div className="grid gap-4">
      <p>You already have an account. Sign in, and you will come back here to join.</p>
      <Button
        onClick={() => {
          keep();
          router.push(next);
        }}
      >
        Sign in to join
      </Button>
    </div>
  );
}

function Accept({ token, organization }: { token: string; organization: string }) {
  const router = useRouter();
  const client = useQueryClient();
  const accept = useMutation({
    mutationFn: () => call(auth.acceptInvitation, { body: { token } }),
    onSuccess: ({ slug }) => {
      client.removeQueries(meQuery);
      router.replace(projectsPath(slug));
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
  onLeft: () => void;
}

function SwitchAccount({ signedInAs, email, onLeft }: SwitchProps) {
  const signOut = useSignOut(onLeft);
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
