'use client';

import { auth } from '@sentineldesk/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { call } from '@/lib/api';
import { useLinkToken } from '@/lib/link-token';
import { stagePath } from '@/lib/paths';
import { DoorLink } from './door-link';

/** Where the link leads that someone needs before adding their first authenticator app. */
export function ConfirmEmail() {
  const token = useLinkToken();
  if (token === undefined) return <Loading what="Checking your link" />;
  if (token === null)
    return (
      <div className="grid gap-4">
        <PageTitle takeFocus>You need a new link</PageTitle>
        <p className="text-soft">
          This link works once, for 10 minutes. Sign in to get another one. If you reloaded this
          page, open the link from the email again.
        </p>
        <DoorLink href="/sign-in">Go to sign in</DoorLink>
      </div>
    );
  return <Confirm key={token} token={token} />;
}

/** A button instead of doing it at once: the reader may not be the one who signed in. */
function Confirm({ token }: { token: string }) {
  const router = useRouter();
  const client = useQueryClient();
  const confirm = useMutation({
    mutationFn: () => call(auth.confirmEmail, { body: { token } }),
    onSuccess: ({ signedIn }) => {
      client.clear();
      router.replace(signedIn ? stagePath.setup : '/sign-in?from=confirmed');
    },
    meta: { visitor: true },
  });
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <PageTitle takeFocus>Confirm your email</PageTitle>
        <p className="text-soft">
          Go on only if you just signed in and want to add your authenticator app. If it was not
          you, close this page and choose a new password.
        </p>
      </div>
      <Problem>{confirm.error?.message}</Problem>
      <Button busy={confirm.isPending} onClick={() => confirm.mutate()}>
        It was me, go on
      </Button>
      <DoorLink href={confirm.isError ? '/sign-in' : '/forgot-password'}>
        {confirm.isError ? 'Sign in to get a new link' : 'It was not me, choose a new password'}
      </DoorLink>
    </div>
  );
}
