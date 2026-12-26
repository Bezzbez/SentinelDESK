'use client';

import { cn } from '@/lib/cn';
import { fullMoment, moment } from '@/lib/format';
import { useHydrated } from '@/lib/use-hydrated';

const here = () => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * The same moment on the reader's own clock, when that is not the one of `zone`. So nobody takes
 * the two times of one event for two events.
 */
export function OnYourClock({ at, zone }: { at: string; zone: string }) {
  if (!useHydrated()) return null;
  const mine = fullMoment(at, here());
  const theirs = fullMoment(at, zone);
  if (mine === theirs) return null;
  const [day, time] = mine.split(', ');
  return (
    <span className="block text-sm text-soft">
      {theirs.startsWith(`${day},`) ? time : mine} for you
    </span>
  );
}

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
