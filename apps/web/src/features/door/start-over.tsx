'use client';

import { Problem } from '@/components/ui/notice';
import { Button } from '@/components/ui/button';
import { useSignOut } from '@/lib/session';

/** The way out of a half-finished sign-in. */
export function StartOver({ email }: { email: string }) {
  const signOut = useSignOut();
  return (
    <div className="grid gap-2 text-sm text-soft">
      <p>
        Signing in as <span className="wrap-anywhere text-ink">{email}</span>.
      </p>
      <Button
        look="plain"
        busy={signOut.isPending}
        onClick={() => signOut.mutate()}
        className="justify-self-start px-0 text-blue"
      >
        Use a different account
      </Button>
      <Problem>{signOut.error?.message}</Problem>
    </div>
  );
}
