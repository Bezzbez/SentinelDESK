import { Clock, UserRoundX, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** An icon and a word: colors mean severity here, not status. */
export function Flag({ Icon, children }: { Icon: LucideIcon; children: ReactNode }) {
  return (
    <span className="inline-flex items-baseline gap-1.5 font-medium text-ink">
      <Icon aria-hidden="true" className="size-4 shrink-0 translate-y-0.5" />
      <span>{children}</span>
    </span>
  );
}

export const Late = () => <Flag Icon={Clock}>Late</Flag>;
/** For a task's owner who was suspended or left the project. */
export const NoAccess = () => <Flag Icon={UserRoundX}>No longer has access</Flag>;
