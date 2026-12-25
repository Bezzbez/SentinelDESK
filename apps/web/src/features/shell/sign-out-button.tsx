'use client';

import { LogOut } from 'lucide-react';
import { useAnnounce } from '@/components/announcer';
import { Button } from '@/components/ui/button';
import { MenuItem } from '@/components/ui/menu';
import { cn } from '@/lib/cn';
import { useSignOut } from '@/lib/session';

interface Props {
  className?: string;
  /** Only the icon on phones. Its name stays for screen readers. */
  compact?: boolean;
}

function useLeave() {
  const announce = useAnnounce();
  const { mutate, isPending } = useSignOut();
  const leave = () =>
    mutate(undefined, {
      onError: ({ message }) => announce(`You are still signed in. ${message}`),
    });
  return { leave, isPending };
}

/** As the last entry of a menu. */
export function SignOutItem() {
  const { leave } = useLeave();
  return (
    <MenuItem onSelect={leave} className="border-t border-line">
      <LogOut aria-hidden="true" strokeWidth={1.75} className="size-5 text-soft" />
      Sign out
    </MenuItem>
  );
}

export function SignOutButton({ className, compact }: Props) {
  const { leave, isPending } = useLeave();
  return (
    <Button look="plain" busy={isPending} onClick={leave} className={className}>
      <LogOut aria-hidden="true" strokeWidth={1.75} className="size-5" />
      <span className={cn(compact && 'max-sm:sr-only')}>Sign out</span>
    </Button>
  );
}
