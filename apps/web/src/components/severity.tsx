import type { Severity } from '@sentineldesk/contracts';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { severityName } from '@/lib/words';

/** Written out, because Tailwind only keeps classes that it finds in the code. */
export const severityStyle: Record<Severity, string> = {
  critical: 'text-critical',
  high: 'text-high',
  medium: 'text-medium',
  low: 'text-low',
};

/** The name of the severity in its color, with a mark. The only use of these colors. */
export function SeverityName({ severity, className }: { severity: Severity; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 font-semibold whitespace-nowrap',
        severityStyle[severity],
        className,
      )}
    >
      <Mark />
      {severityName[severity]}
    </span>
  );
}

/** Other words first, then the most severe of what they are about. */
export function SeverityMark({ severity, children }: { severity: Severity; children: ReactNode }) {
  return (
    <span className="inline-flex items-baseline gap-2 font-medium text-ink">
      <span className={cn('translate-y-0.5', severityStyle[severity])}>
        <Mark />
      </span>
      <span>
        {children}, <span className={severityStyle[severity]}>{severityName[severity]}</span>
      </span>
    </span>
  );
}

const Mark = () => (
  <svg aria-hidden="true" viewBox="0 0 10 12" className="h-3 w-2.5 shrink-0 fill-current">
    <path d="M5 0l5 3v6l-5 3-5-3V3z" />
  </svg>
);
