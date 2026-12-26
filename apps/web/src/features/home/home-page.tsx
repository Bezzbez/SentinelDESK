'use client';

import type { Finding, Home, Role } from '@sentineldesk/contracts';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Empty } from '@/components/empty';
import { LoadProblem } from '@/components/load-problem';
import { LoadingRows } from '@/components/loading-rows';
import { PageTitle } from '@/components/page-title';
import { buttonStyle } from '@/components/ui/button';
import { findingsPath, projectsPath, tasksPath } from '@/lib/paths';
import { useOrganization } from '@/lib/organization';
import { useToday } from '@/queries/organization';
import { startFilters, toAddress } from '../tasks/filters';
import { AttentionRow, FindingRow } from './attention';
import { DateGap, isPlanned, scaleOf } from './date-gap';
import { Recent } from './recent';
import { Side } from './side';
import { homeQuery } from './queries';
import { TaskRows } from './task-rows';

/** docs/decisions.md, D34. */
const about: Record<Role, string> = {
  admin: 'Critical findings, late tasks and waiting retests in the whole organization',
  manager: 'Critical findings, late tasks and waiting retests that you can see',
  member: 'Your late tasks, and the findings that you can see',
};
const calm: Record<Role, string> = {
  admin: 'No critical finding is open, no task is late, and no fix waits for a retest.',
  manager: 'No critical finding is open, no task is late, and no fix waits for a retest.',
  member: 'None of your tasks is late, and no critical finding or retest waits.',
};

/** Where an organization opens: what needs this person now, then what comes next. */
export function HomePage() {
  const { slug: org, role } = useOrganization();
  const home = useQuery(homeQuery(org));
  return (
    <div className="grid grid-cols-1 gap-6">
      <header>
        <PageTitle>Needs attention today</PageTitle>
        <p className="mt-1 text-soft">{about[role]}</p>
      </header>
      {home.data ? (
        <LoadedHome home={home.data} />
      ) : home.isError ? (
        <LoadProblem failure={home.error} retry={home.refetch} />
      ) : (
        <LoadingRows what="Loading your home page" />
      )}
    </div>
  );
}

function LoadedHome({ home }: { home: Home }) {
  const { slug: org } = useOrganization();
  const { attention, conflicts } = home;
  const above = attention.items.flatMap((item) => (item.why === 'late' ? [] : [item.finding]));
  // Each finding once: the ones above show their dates there.
  const others = conflicts.findings.filter(({ number }) => !above.some((a) => a.number === number));
  const at = scaleOf([...above, ...others], useToday());
  const gap = (finding: Finding) =>
    isPlanned(finding) && finding.daysShort !== null && <DateGap finding={finding} at={at} />;
  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:grid-rows-[auto_1fr]">
      {home.projects?.active === 0 && !home.attention.total ? (
        <Empty
          title="No active projects"
          action={
            <Link href={projectsPath(org)} className={buttonStyle({ look: 'quiet' })}>
              Go to the projects
            </Link>
          }
        >
          Create a project, choose who works on it, then add its tasks. Late tasks and critical
          findings show up here.
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-8">
          <AttentionList attention={attention} gap={gap} />
          <Conflicts
            findings={others}
            left={conflicts.total - conflicts.findings.length + others.length}
            total={conflicts.total}
            gap={gap}
          />
          <NextTasks home={home} />
        </div>
      )}
      <Side home={home} />
      {home.recent.length > 0 && <Recent events={home.recent} />}
    </div>
  );
}

type Gap = (finding: Finding) => ReactNode;

function AttentionList({
  attention: { total, items },
  gap,
}: Pick<Home, 'attention'> & { gap: Gap }) {
  const { slug: org, role } = useOrganization();
  if (!total)
    return (
      <div className="lit animate-rise flex items-center gap-4 rounded-xl p-5">
        <CircleCheck aria-hidden="true" strokeWidth={1.75} className="size-8 shrink-0 text-blue" />
        <div>
          <h2 className="text-xl">Nothing needs attention</h2>
          <p className="mt-0.5 text-soft">{calm[role]}</p>
        </div>
      </div>
    );
  const owner = role === 'member' ? 'me' : 'everyone';
  return (
    <div className="lit animate-rise rounded-xl">
      <ul aria-label="Needs attention today">
        {items.map((item, index) => (
          <AttentionRow
            key={item.why === 'late' ? item.task.id : item.finding.number}
            item={item}
            first={index === 0}
            gap={gap}
          />
        ))}
      </ul>
      {total > items.length && (
        <p className="flex min-h-13 flex-wrap items-center gap-x-5 border-t border-line px-5 text-soft">
          {total - items.length} more.
          <Link
            href={tasksPath(org) + toAddress({ ...startFilters, owner, late: 'true' })}
            className="flex min-h-11 items-center font-medium text-blue hover:underline"
          >
            All late tasks
          </Link>
          <Link
            href={findingsPath(org)}
            className="flex min-h-11 items-center font-medium text-blue hover:underline"
          >
            All open findings
          </Link>
        </p>
      )}
    </div>
  );
}

interface ConflictsProps {
  /** The ones that the page does not show yet. */
  findings: Finding[];
  /** How many more there are than the page shows above. */
  left: number;
  total: number;
  gap: Gap;
}

/** R8: what a project tool or a scanner alone cannot see. */
function Conflicts({ findings, left, total, gap }: ConflictsProps) {
  const { slug: org } = useOrganization();
  if (!left) return null;
  return (
    <section aria-labelledby="conflicts" className="animate-rise after-40 grid grid-cols-1 gap-4">
      <div>
        <h2 id="conflicts" className="text-xl">
          Dates that don&apos;t fit
        </h2>
        <p className="mt-0.5 text-soft">
          {left === 1 ? 'This finding is' : 'These findings are'} due before the task that fixes{' '}
          {left === 1 ? 'it' : 'them'} ends.
        </p>
      </div>
      <div className="rounded-xl border border-line bg-panel">
        <ul aria-label="Dates that don't fit" className="empty:hidden">
          {findings.map((finding) => (
            <FindingRow key={finding.number} finding={finding}>
              {gap(finding)}
            </FindingRow>
          ))}
        </ul>
        {left > findings.length && (
          <Link
            href={`${findingsPath(org)}?plan=conflict`}
            className="flex min-h-13 items-center px-5 font-medium text-blue not-first:border-t not-first:border-line hover:underline"
          >
            See all {total} of them
          </Link>
        )}
      </div>
    </section>
  );
}

function NextTasks({ home: { next, mine } }: { home: Home }) {
  const { slug: org } = useOrganization();
  return (
    <section aria-labelledby="next" className="animate-rise after-80 grid grid-cols-1 gap-4">
      <h2 id="next" className="text-xl">
        Your next tasks
      </h2>
      <div className="rounded-xl border border-line bg-panel">
        {next.length ? (
          <TaskRows label="Your next tasks" tasks={next} />
        ) : mine.unfinished ? (
          <p className="px-5 py-4 text-soft">All your unfinished tasks are late.</p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
            <p className="text-soft">
              You have no unfinished tasks. Tasks that you own appear here until they are done.
            </p>
            <Link
              href={tasksPath(org) + toAddress({ ...startFilters, owner: 'everyone' })}
              className={buttonStyle({ look: 'quiet' })}
            >
              Show everyone&apos;s tasks
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
