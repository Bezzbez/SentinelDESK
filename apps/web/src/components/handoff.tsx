'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { ApiFailure } from '@/lib/api';
import { cn } from '@/lib/cn';
import { duration, isCalm } from '@/lib/motion';
import { LoadProblem } from './load-problem';

interface Props {
  /** The content, also when there is nothing to show. Nothing here means that it is on its way. */
  children: ReactNode;
  loading: ReactNode;
  failure: ApiFailure | null;
  retry: () => void;
  className?: string;
}

/**
 * From the grey shape of something to the thing itself: the shape fades out over it, and nothing
 * below moves twice. Only the first time. Newer data simply takes the place of the old.
 */
export function Handoff({ children, loading, failure, retry, className }: Props) {
  const here = Boolean(children);
  const [shape, setShape] = useState<'waiting' | 'leaving' | 'gone'>(here ? 'gone' : 'waiting');
  if (shape === 'waiting' && (here || failure))
    // With reduced motion there is no fading, and so no end of it either.
    setShape(here && !isCalm() ? 'leaving' : 'gone');
  if (shape === 'gone' && !here && !failure) setShape('waiting');
  useEffect(() => {
    if (shape !== 'leaving') return;
    const over = setTimeout(() => setShape('gone'), duration.normal);
    return () => clearTimeout(over);
  }, [shape]);
  return (
    <div className={cn('relative grid grid-cols-1 gap-4', className)}>
      {shape !== 'gone' && (
        <div
          aria-hidden={shape === 'leaving' || undefined}
          className={cn(
            shape === 'leaving' &&
              'animate-leave pointer-events-none absolute inset-0 z-1 overflow-hidden',
          )}
        >
          {loading}
        </div>
      )}
      {here ? children : failure && <LoadProblem failure={failure} retry={retry} />}
    </div>
  );
}
