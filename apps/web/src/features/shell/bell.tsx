import { Bell } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { notificationsPath } from '@/lib/paths';

interface Props {
  org: string;
  /** Undefined until it is known, and when it could not be loaded. */
  unread: number | undefined;
  /** With its name beside it, for the sidebar. */
  spelledOut?: boolean;
}

/** Leads to the notifications and says how many are unread. */
export function BellLink({ org, unread, spelledOut }: Props) {
  const href = notificationsPath(org);
  return (
    <Link
      href={href}
      aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      aria-current={usePathname() === href ? 'page' : undefined}
      className={cn(
        'group relative flex min-h-11 shrink-0 items-center rounded-lg font-medium text-soft transition-colors duration-fast hover:text-ink aria-[current]:bg-line aria-[current]:text-ink',
        spelledOut ? 'gap-3 px-3' : 'size-11 justify-center tight:size-touch tight:min-h-touch',
      )}
    >
      <Bell
        aria-hidden="true"
        strokeWidth={1.75}
        className="size-5 shrink-0 group-aria-[current]:text-blue"
      />
      {spelledOut && 'Notifications'}
      {Boolean(unread) && (
        <span
          className={cn(
            // A dot next to very large text. The link says the number.
            'min-w-5 rounded-full bg-blue px-1.5 text-center text-xs font-semibold text-bg tabular-nums',
            spelledOut
              ? 'ml-auto'
              : 'absolute top-0.5 left-6 tight:right-0 tight:left-auto tight:size-2.5 tight:min-w-0 tight:overflow-hidden tight:px-0 tight:text-transparent',
          )}
        >
          {unread! > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  );
}
