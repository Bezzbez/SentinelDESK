'use client';

import { auth } from '@sentineldesk/contracts';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useAnnounce } from '@/components/announcer';
import { PageTitle } from '@/components/page-title';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { call } from '@/lib/api';

/** Knowing the password is not enough to add the first authenticator app. */
export function AskForSetupLink({ email }: { email: string }) {
  const announce = useAnnounce();
  const [sent, setSent] = useState(false);
  const ask = useMutation({
    mutationFn: () => call(auth.requestSetupLink),
    onSuccess: () => {
      if (sent) announce('Another link is on its way.');
      setSent(true);
    },
  });
  const address = <b className="font-medium wrap-anywhere text-ink">{email}</b>;
  return (
    <div className="grid gap-4">
      {sent ? (
        <>
          <PageTitle key="sent" takeFocus>
            Check your email
          </PageTitle>
          <p className="text-soft">
            A link is on its way to {address}. Open it in this browser. It works once, for 10
            minutes.
          </p>
          <p className="text-soft">Nothing there? Look in your spam folder.</p>
        </>
      ) : (
        <>
          <PageTitle key="ask" takeFocus>
            Confirm your email first
          </PageTitle>
          <p className="text-soft">
            Your account has no authenticator app yet. Before you add one, we send a link to{' '}
            {address}, so that nobody else can do it with your password.
          </p>
        </>
      )}
      <Problem>{ask.error?.message}</Problem>
      <Button
        look={sent ? 'quiet' : 'main'}
        busy={ask.isPending}
        onClick={() => ask.mutate()}
        className={sent ? 'justify-self-start' : undefined}
      >
        {sent ? 'Send another link' : 'Send the link'}
      </Button>
    </div>
  );
}
