import { fullMoment, moment } from '@/lib/format';

const here = () => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/** A time in the reader's own zone. Pointing at it shows all of it, with the name of that zone. */
export const Moment = ({ at, className }: { at: string; className?: string }) => (
  <time dateTime={at} title={`${fullMoment(at, here())}, ${here()} time`} className={className}>
    {moment(at)}
  </time>
);
