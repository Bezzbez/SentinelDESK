import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface Props {
  title: string;
  children: ReactNode;
  /** The next step, when there is one. */
  action?: ReactNode;
  /** The folder is for the archive only: docs/design-system.md. */
  art?: 'panels' | 'folder';
}

/** Says what belongs here while there is nothing yet. */
export function Empty({ title, children, action, art = 'panels' }: Props) {
  return (
    <div className="grid grid-cols-1 justify-items-center gap-3 px-4 pb-10 text-center">
      <div
        aria-hidden="true"
        className={cn('size-[min(14rem,60vw)]', art === 'folder' ? 'folder-art' : 'empty-art')}
      />
      <h2 className="text-xl">{title}</h2>
      <p className="max-w-prose text-soft">{children}</p>
      {action}
    </div>
  );
}
