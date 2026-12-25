'use client';

import { LogOut } from 'lucide-react';
import { useAnnounce } from '@/components/announcer';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { useSignOut } from '@/lib/session';

interface Props {
  className?: string;
  /** Only the icon on phones. Its name stays for screen readers. */
  compact?: boolean;
}

export function SignOutButton({ className, compact }: Props) {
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
      <span className={cn(compact && 'max-sm:sr-only')}>Sign out</span>
    </Button>
  );
}
