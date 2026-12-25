'use client';

import { me } from '@sentineldesk/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { call } from '@/lib/api';
import { useLinkToken } from '@/lib/link-token';
import { meQuery } from '@/lib/session';
import { DoorLink } from './door-link';

/** Where the link leads that was sent to somebody's new address. */
export function NewEmail() {
  const token = useLinkToken();
  if (token === undefined) return <Loading what="Checking your link" />;
  if (token === null)
    return (
      <div className="grid gap-4">
        <PageTitle takeFocus>You need a new link</PageTitle>
        <p className="text-soft">
          This link works once, for 10 minutes. Ask for another one on your account page. If you
          reloaded this page, open the link from the email again.
        </p>
        <DoorLink href="/account">Go to your account</DoorLink>
      </div>
    );
  return <Confirm key={token} token={token} />;
}

function Confirm({ token }: { token: string }) {
  const client = useQueryClient();
  const confirm = useMutation({
    mutationFn: () => call(me.confirmEmail, { body: { token } }),
    onSuccess: (now) => client.setQueryData(meQuery.queryKey, now),
    // Leading away to sign in would lose the link.
    meta: { visitor: true },
  });
  if (confirm.isSuccess)
    return (
      <div className="grid gap-4">
        <PageTitle takeFocus>Your email address is changed</PageTitle>
        <p className="text-soft wrap-anywhere">
          Sign in with <b className="font-medium text-ink">{confirm.data.user.email}</b> from now
          on. Your other devices were signed out.
        </p>
        <DoorLink href="/account">Go to your account</DoorLink>
      </div>
    );
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <PageTitle takeFocus>Use this email address?</PageTitle>
        <p className="text-soft">
          Your account moves to the address that this link was sent to. Invitations that were sent
          to your old address stay there.
        </p>
      </div>
      <Problem>
        {confirm.error?.status === 401
          ? 'You are not signed in here. Sign in in another tab, then come back and try again.'
          : confirm.error?.message}
      </Problem>
      <Button busy={confirm.isPending} onClick={() => confirm.mutate()}>
        Use this address
      </Button>
    </div>
  );
}
