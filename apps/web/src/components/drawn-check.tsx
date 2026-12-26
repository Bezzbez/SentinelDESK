import { cn } from '@/lib/cn';

/**
 * A check that draws itself. Inside something with `data-reached` it draws when that is set, and a
 * page that opens with it shows it at once. With `arriving` it draws as soon as it is there.
 */
export function DrawnCheck({ arriving, className }: { arriving?: boolean; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      data-reached={arriving}
      className={cn('size-4 shrink-0 fill-none stroke-current stroke-2', className)}
    >
      <path
        d="M3 8.5 6.5 12 13 4.5"
        pathLength="1"
        className={cn('tick', arriving && 'tick-now')}
      />
    </svg>
  );
}
