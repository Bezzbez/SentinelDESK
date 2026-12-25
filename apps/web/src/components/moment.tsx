'use client';

import { cn } from '@/lib/cn';
import { fullMoment, moment } from '@/lib/format';
import { useHydrated } from '@/lib/use-hydrated';

const here = () => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * A time in the reader's own zone. Pointing at it shows all of it, with the name of that zone. The
 * server does not know the zone, so until the browser takes over only the place for it is kept.
 */
export function Moment({ at, className }: { at: string; className?: string }) {
  if (!useHydrated())
    return (
      <time dateTime={at} className={cn('invisible', className)}>
        {fullMoment(at, 'UTC')}
      </time>
    );
  return (
    <time dateTime={at} title={`${fullMoment(at, here())}, ${here()} time`} className={className}>
      {moment(at)}
    </time>
  );
}
