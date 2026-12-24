import { initials } from '@/lib/format';

export function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-9 shrink-0 place-items-center rounded-full border border-field bg-navy text-xs font-semibold"
    >
      {initials(name)}
    </span>
  );
}
