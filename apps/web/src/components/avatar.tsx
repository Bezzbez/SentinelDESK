import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full border border-field bg-navy text-xs font-semibold',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
