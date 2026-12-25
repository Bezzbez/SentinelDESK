import { cn } from '@/lib/cn';
import { Hexagon } from './hexagon';

/** The hexagon and the name: the one logo, inside and outside. It grows with its text size. */
export const Logo = ({ className }: { className?: string }) => (
  <span
    className={cn(
      'flex shrink-0 items-center gap-[0.6em] font-head leading-none font-bold',
      className,
    )}
  >
    <Hexagon className="size-[1.75em]" />
    SentinelDesk
  </span>
);
