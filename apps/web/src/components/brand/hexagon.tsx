import { cn } from '@/lib/cn';

/** The one symbol of the brand. The same drawing is in src/app/icon.svg. */
export function Hexagon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn('size-7 shrink-0', className)}>
      <path
        d="M16 2.5 27.7 9.25v13.5L16 29.5 4.3 22.75V9.25z"
        fill="none"
        strokeWidth="2.2"
        strokeLinejoin="round"
        className="stroke-blue"
      />
      <path d="m16 8.5 6.5 3.75L16 16 9.5 12.25z" className="fill-ink" />
      <path d="M9.5 12.25 16 16v7.5l-6.5-3.75z" className="fill-blue" />
      <path d="M22.5 12.25 16 16v7.5l6.5-3.75z" className="fill-violet" />
    </svg>
  );
}
