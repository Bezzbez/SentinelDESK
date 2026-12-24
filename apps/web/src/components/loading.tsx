import { cn } from '@/lib/cn';
import { Hexagon } from './brand/hexagon';

export function Loading({ what, className }: { what: string; className?: string }) {
  return (
    <div
      role="status"
      className={cn('animate-late grid justify-items-center gap-3 py-16 text-soft', className)}
    >
      <Hexagon className="animate-breathe size-10" />
      {what}
    </div>
  );
}
