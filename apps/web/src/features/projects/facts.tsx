import type { Project } from '@sentineldesk/contracts';
import { Archive, Ban, CircleCheck, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Flag } from '@/components/flag';
import { Progress } from '@/components/progress';
import { Suspended } from '@/components/suspended';
import { dayText } from '@/lib/days';
import { count, projectStatusName } from '@/lib/words';

/** What needs attention about a project, or that it has ended. Nothing when it simply goes on. */
export function ProjectState({
  project: { status, health, tasks, findings },
}: {
  project: Project;
}) {
  if (status !== 'active')
    return (
      <Flag Icon={status === 'archived' ? Archive : CircleCheck}>{projectStatusName[status]}</Flag>
    );
  if (health === 'blocked')
    return <Flag Icon={Ban}>Blocked by {count(findings.critical, 'critical finding')}</Flag>;
  if (!health) return null;
  const reasons = [
    ...(tasks.late ? [count(tasks.late, 'late task')] : []),
    ...(findings.conflicts ? [count(findings.conflicts, 'date conflict')] : []),
  ];
  return <Flag Icon={TriangleAlert}>{['At risk', ...reasons].join(', ')}</Flag>;
}

/** Progress, lead and end date: the same on a card and on the project's own page. */
export function ProjectFacts({ project: { lead, endsOn, tasks } }: { project: Project }) {
  return (
    <>
      <Fact name="Progress">
        <Progress done={tasks.done} total={tasks.total} />
      </Fact>
      <Fact name="Lead">
        <span className="font-medium wrap-anywhere">{lead.name}</span>
        {!lead.active && (
          <span className="block">
            <Suspended />
          </span>
        )}
      </Fact>
      <Fact name="Ends">
        <span className="font-medium">{endsOn ? dayText(endsOn) : 'No end date'}</span>
      </Fact>
    </>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="mb-0.5 text-sm text-soft">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}
