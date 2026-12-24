'use client';

import { LogOut } from 'lucide-react';
import { useAnnounce } from '@/components/announcer';
import { Button } from '@/components/ui/button';
import { useSignOut } from '@/lib/session';

export function SignOutButton({ className }: { className?: string }) {
  const announce = useAnnounce();
  const signOut = useSignOut();
  return (
    <Button
      look="plain"
      busy={signOut.isPending}
      onClick={() =>
        signOut.mutate(undefined, {
          onError: ({ message }) => announce(`You are still signed in. ${message}`),
        })
      }
      className={className}
    >
      <LogOut aria-hidden="true" strokeWidth={1.75} className="size-5" />
      Sign out
    </Button>
  );
}
