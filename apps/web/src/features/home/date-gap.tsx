import type { Finding } from '@sentineldesk/contracts';
import { severityStyle } from '@/components/severity';
import { cn } from '@/lib/cn';
import { dayNumber } from '@/lib/days';

type Planned = Finding & { task: NonNullable<Finding['task']> };
export const isPlanned = (finding: Finding): finding is Planned => finding.task !== null;

/** One scale for all bars of a list, so that they can be compared. */
export function scaleOf(findings: Finding[], today: string | undefined) {
  const planned = findings.filter(isPlanned);
  const from = Math.min(
    ...planned.map(({ dueOn }) => dayNumber(dueOn)),
    ...(today ? [dayNumber(today)] : []),
  );
  const to = Math.max(...planned.map(({ task }) => dayNumber(task.endsOn))) + 1;
  // In percent, and never outside: a task may have started long ago.
  return (day: number) => Math.min(100, Math.max(0, ((day - from) / (to - from)) * 100));
}

/**
 * The task as a bar, the day the finding is due as a crystal, and the days that are missing
 * between them. The words next to it say the same, so it is hidden from screen readers.
 */
export function DateGap({ finding, at }: { finding: Planned; at: (day: number) => number }) {
  const start = at(dayNumber(finding.task.startsOn));
  // Dates count to the end of their day.
  const due = at(dayNumber(finding.dueOn) + 1);
  const end = at(dayNumber(finding.task.endsOn) + 1);
  const from = Math.min(start, due);
  return (
    <svg
      aria-hidden="true"
      className={cn('mt-1.5 h-5 w-full max-w-lg overflow-visible', severityStyle[finding.severity])}
    >
      <rect y="9" width="100%" height="2" rx="1" className="fill-line" />
      <rect
        x={`${from}%`}
        y="5"
        width={`${end - from}%`}
        height="10"
        rx="5"
        className="fill-blue/35 stroke-blue"
      />
      <rect
        x={`${due}%`}
        y="5"
        width={`${end - due}%`}
        height="10"
        rx="5"
        className="fill-current opacity-55"
      />
      <svg x={`${due}%`} y="10" className="overflow-visible">
        <path d="M0-9 6 0 0 9-6 0Z" className="fill-current stroke-panel" strokeWidth="2" />
      </svg>
    </svg>
  );
}
