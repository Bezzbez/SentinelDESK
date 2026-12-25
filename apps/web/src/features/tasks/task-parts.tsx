import type { Task } from '@sentineldesk/contracts';
import { CalendarX2 } from 'lucide-react';
import { Flag, Late, NoAccess } from '@/components/flag';
import { SeverityMark } from '@/components/severity';
import { dayText } from '@/lib/days';
import { count } from '@/lib/words';

export function Owner({ owner }: Pick<Task, 'owner'>) {
  return (
    <span className="wrap-anywhere">
      {owner.name}
      {!owner.active && (
        <span className="block text-sm">
          <NoAccess />
        </span>
      )}
    </span>
  );
}

export function Ends({ task: { endsOn, late } }: { task: Task }) {
  return (
    <span className="flex flex-wrap gap-x-3">
      <span className="whitespace-nowrap">{dayText(endsOn)}</span>
      {late && <Late />}
    </span>
  );
}

/** The open findings that wait for this task, by the most severe one. Nothing without any. */
export function TaskFindings({ task: { findings } }: { task: Task }) {
  if (!findings.worst) return null;
  return (
    <span className="grid gap-0.5">
      <SeverityMark severity={findings.worst}>
        Fixes {count(findings.open, 'open finding')}
      </SeverityMark>
      {findings.conflictOn && (
        <Flag Icon={CalendarX2}>Finding due {dayText(findings.conflictOn)}</Flag>
      )}
    </span>
  );
}
