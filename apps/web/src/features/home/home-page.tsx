'use client';

import type { Home, Role } from '@sentineldesk/contracts';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck } from 'lucide-react';
import Link from 'next/link';
import { Empty } from '@/components/empty';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { buttonStyle } from '@/components/ui/button';
import { projectsPath, tasksPath } from '@/lib/paths';
import { useOrganization } from '../shell/organization';
import { startFilters, toAddress } from '../tasks/filters';
import { Numbers } from './numbers';
import { homeQuery } from './queries';
import { TaskRows } from './task-rows';

/** docs/decisions.md, D34. */
const about: Record<Role, string> = {
  admin: 'Late tasks in every active project',
  manager: 'Late tasks in the projects you can see',
  member: 'Your late tasks',
};
const calm: Record<Role, string> = {
  admin: 'No task is past its end date.',
  manager: 'No task in your projects is past its end date.',
  member: 'None of your tasks is past its end date.',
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
        <Loading what="Loading your home page" />
      )}
    </div>
  );
}

function LoadedHome({ home }: { home: Home }) {
  const { slug: org } = useOrganization();
  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
      {home.projects?.active === 0 ? (
        <Empty
          title="No active projects"
          action={
            <Link href={projectsPath(org)} className={buttonStyle({ look: 'quiet' })}>
              Go to the projects
            </Link>
          }
        >
          Create a project, choose who works on it, then add its tasks. Late tasks show up here.
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-8">
          <Attention attention={home.attention} />
          <NextTasks home={home} />
        </div>
      )}
      <Numbers home={home} />
    </div>
  );
}

function Attention({ attention: { total, tasks } }: Pick<Home, 'attention'>) {
  const { slug: org, role } = useOrganization();
  if (!total)
    return (
      <div className="lit animate-rise flex items-center gap-4 rounded-xl p-5">
        <CircleCheck aria-hidden="true" strokeWidth={1.75} className="size-8 shrink-0 text-blue" />
        <div>
          <h2 className="text-xl">Nothing is late</h2>
          <p className="mt-0.5 text-soft">{calm[role]}</p>
        </div>
      </div>
    );
  const owner = role === 'member' ? 'me' : 'everyone';
  return (
    <div className="lit animate-rise rounded-xl">
      <TaskRows label="Late tasks" tasks={tasks} withOwner={role !== 'member'} />
      {total > tasks.length && (
        <Link
          href={tasksPath(org) + toAddress({ ...startFilters, owner, late: 'true' })}
          className="flex min-h-13 items-center border-t border-line px-5 font-medium text-blue hover:underline"
        >
          See all {total} late tasks
        </Link>
      )}
    </div>
  );
}

function NextTasks({ home: { next, mine } }: { home: Home }) {
  const { slug: org } = useOrganization();
  return (
    <section aria-labelledby="next" className="animate-rise after-40 grid grid-cols-1 gap-4">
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
