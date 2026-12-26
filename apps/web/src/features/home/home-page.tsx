'use client';

import type { Finding, Home, Role } from '@sentineldesk/contracts';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Empty } from '@/components/empty';
import { LoadProblem } from '@/components/load-problem';
import { PageTitle } from '@/components/page-title';
import { buttonStyle } from '@/components/ui/button';
import { findingsPath, projectsPath, tasksPath } from '@/lib/paths';
import { useOrganization } from '@/lib/organization';
import { useToday } from '@/queries/organization';
import { startFilters, toAddress } from '../tasks/filters';
import { AboutFinding, AttentionCard } from './attention';
import { ActiveProjects, OpenFindings, People, YourTasks } from './boxes';
import { boxStyle } from './box';
import { DateGap, isPlanned, scaleOf } from './date-gap';
import { Recent } from './recent';
import { homeQuery } from './queries';
import { Trend } from './trend';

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
        <LoadingHome />
      )}
    </div>
  );
}

/** The shape of the page, so that nothing jumps when it arrives. */
const LoadingHome = () => (
  <div role="status" className="animate-late">
    <span className="sr-only">Loading your home page</span>
    <div aria-hidden="true" className="grid gap-4">
      <div className="glass flex h-72 flex-wrap items-center gap-x-12 overflow-hidden rounded-xl p-7">
        <div className="grid flex-[1_1_14rem] gap-4">
          <span className="glass-part h-3 w-32 rounded-full opacity-70" />
          <span className="glass-part h-7 w-4/5 rounded-lg" />
          <span className="glass-part h-7 w-3/5 rounded-lg" />
          <span className="glass-part mt-3 h-11 w-36 rounded-lg" />
        </div>
        <div className="flex flex-[2_1_24rem] justify-around max-sm:hidden">
          {[0, 1, 2, 3].map((place) => (
            <span key={place} className="grid justify-items-center gap-4">
              <span className="glass-part size-24 rounded-xl" />
              <span className="glass-part h-3 w-20 rounded-full opacity-70" />
            </span>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-4">
        {[0, 1, 2, 3].map((place) => (
          <div key={place} className="glass grid h-44 content-start gap-3.5 rounded-xl p-5">
            <span className="glass-part h-3 w-20 rounded-full opacity-70" />
            <span className="glass-part h-4 w-4/5 rounded-full" />
            <span className="glass-part h-3 w-3/5 rounded-full opacity-70" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

function LoadedHome({ home }: { home: Home }) {
  const { slug: org } = useOrganization();
  const { attention, conflicts } = home;
  const above = attention.items.flatMap((item) => (item.why === 'late' ? [] : [item.finding]));
  // Each finding once: the ones above show their dates there.
  const others = conflicts.findings.filter(({ number }) => !above.some((a) => a.number === number));
  const at = scaleOf([...above, ...others], useToday());
  const gap = (finding: Finding) =>
    isPlanned(finding) && finding.daysShort !== null && <DateGap finding={finding} at={at} />;
  const empty = home.projects?.active === 0 && !attention.total;
  return (
    <>
      {empty ? (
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
        <AttentionList attention={attention} gap={gap} />
      )}
      {/* As many columns as fit, and all end at the same line. */}
      <div className="animate-rise after-80 grid grid-cols-[repeat(auto-fit,minmax(min(100%,18.5rem),1fr))] gap-4">
        <Column>
          <YourTasks home={home} withList={!empty} />
        </Column>
        {(home.projects || home.progress.length > 0) && (
          <Column>
            <ActiveProjects home={home} />
          </Column>
        )}
        <Column>
          <OpenFindings home={home} />
          <Trend />
          <People home={home} />
        </Column>
      </div>
      {/* Over the whole width, or the boxes beside it would be stretched and mostly empty. */}
      {!empty && (
        <Conflicts
          findings={others}
          left={conflicts.total - conflicts.findings.length + others.length}
          total={conflicts.total}
          gap={gap}
        />
      )}
      {home.recent.length > 0 && <Recent events={home.recent} />}
    </>
  );
}

/** The boxes share the room that is left. */
const Column = ({ children }: { children: ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-4 *:grow">{children}</div>
);

/** How wide each card is, so that no row holds a single one. Those of the last row fill it. */
const wideFor = (cards: number) =>
  cards % 4 === 0 || cards === 7
    ? 'basis-full @md:basis-[calc(50%-1rem)] @5xl:basis-[calc(25%-1rem)]'
    : 'basis-full @md:basis-[calc(50%-1rem)] @3xl:basis-[calc(33.3%-1rem)]';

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
    <div className="@container grid grid-cols-1 gap-4">
      {/* The first one has the whole width, the others stand beside each other below it. */}
      <ul aria-label="Needs attention today" className="flex flex-wrap gap-4">
        {items.map((item, index) => (
          <AttentionCard
            key={item.why === 'late' ? item.task.id : item.finding.number}
            item={item}
            first={index === 0}
            gap={gap}
            wide={wideFor(items.length - 1)}
          />
        ))}
      </ul>
      {total > items.length && (
        <p className="flex flex-wrap items-center gap-x-5 text-soft">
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
    <section aria-labelledby="conflicts" className={boxStyle}>
      <h2 id="conflicts" className="px-3 pt-2 text-xl">
        Dates that don&apos;t fit
      </h2>
      <p className="px-3 pt-0.5 pb-1 text-sm text-soft">
        {left === 1 ? 'This finding is' : 'These findings are'} due before the task that fixes{' '}
        {left === 1 ? 'it' : 'them'} ends.
      </p>
      <ul
        aria-label="Dates that don't fit"
        className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-x-4 empty:hidden"
      >
        {findings.map((finding) => (
          <li key={finding.number} className="grid gap-0.5 px-3 py-2.5">
            <AboutFinding finding={finding} />
            {gap(finding)}
          </li>
        ))}
      </ul>
      {left > findings.length && (
        <Link
          href={`${findingsPath(org)}?plan=conflict`}
          className="flex min-h-11 items-center px-3 font-medium text-blue hover:underline"
        >
          See all {total} of them
        </Link>
      )}
    </section>
  );
}
