import type { Finding } from '@sentineldesk/contracts';
import { CalendarX2 } from 'lucide-react';
import type { ReactNode } from 'react';
import type { GlassShape } from '@/components/glass-icon';
import { severityStyle } from '@/components/severity';
import { dayText } from '@/lib/days';
import { count, findingStatus, sd, severityName } from '@/lib/words';
import type { MapNode } from './layout';

interface Face {
  name: string;
  shape: GlassShape;
  color: string;
  says?: string;
  note?: ReactNode;
}

/** What a box on the map shows. */
export function faceOf({ column, findings }: MapNode): Face {
  const [finding] = findings as [Finding, ...Finding[]];
  const { task, planned, system, title, severity, number, daysShort } = finding;
  // Not "open findings": the map has at most 100, and only those the reader can see.
  const here = `${count(findings.length, 'finding')} here`;
  switch (column) {
    case 0:
      return {
        name: task!.project.name,
        shape: 'project',
        color: 'text-blue',
        says: 'Project',
        note: here,
      };
    case 1:
      return task
        ? {
            name: task.title,
            shape: 'task',
            color: 'text-blue',
            says: 'Task',
            note:
              task.status === 'done'
                ? 'Done'
                : `${task.late ? 'Late, ended' : 'Ends'} ${dayText(task.endsOn)}`,
          }
        : {
            name: planned ? 'A task that you can’t see' : 'No task yet',
            shape: 'task',
            color: 'text-soft opacity-60',
          };
    case 2:
      return {
        name: `${sd(number)} ${title}`,
        shape: 'finding',
        color: severityStyle[severity],
        says: `${severityName[severity]} finding`,
        note: (
          <>
            {daysShort !== null && (
              <CalendarX2
                aria-label="Due before its task ends"
                className="mr-1 inline size-3.5 align-[-2px] text-ink"
              />
            )}
            {severityName[severity]}, {findingStatus(finding).toLowerCase()}
          </>
        ),
      };
    case 3:
      return {
        name: system.name,
        shape: system.kind,
        color: 'text-violet',
        says: 'System',
        note: here,
      };
  }
}
