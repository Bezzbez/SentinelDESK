import { Severity, type Home } from '@sentineldesk/contracts';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SeverityName } from '@/components/severity';
import { findingsPath, peoplePath, projectsPath, tasksPath } from '@/lib/paths';
import { noun } from '@/lib/words';
import { useOrganization } from '../shell/organization';
import { startFilters, toAddress, type Filters } from '../tasks/filters';

interface Figure {
  n: number;
  name: ReactNode;
  /** The list that shows exactly these. */
  href: string;
}

/** Single numbers, each leading to the list that it counts. */
export function Numbers({ home: { mine, projects, people, findings } }: { home: Home }) {
  const { slug: org } = useOrganization();
  const tasks = (filters: Partial<Filters>) =>
    tasksPath(org) + toAddress({ ...startFilters, ...filters });
  const everyone = { owner: 'everyone' };

  return (
    <div className="animate-rise after-80 grid gap-4 sm:max-lg:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
      <Group
        name="Your tasks"
        figures={[
          { n: mine.unfinished, name: 'unfinished', href: tasks({}) },
          // The late tasks above are the member's own, so this would say it twice.
          ...(projects ? [{ n: mine.late, name: 'late', href: tasks({ late: 'true' }) }] : []),
          { n: mine.dueSoon, name: 'ending soon', href: tasks({ dueSoon: 'true' }) },
        ]}
      />
      <Group
        name="Open findings"
        figures={Severity.options.map((severity) => ({
          n: findings[severity],
          name: <SeverityName severity={severity} />,
          href: `${findingsPath(org)}?severity=${severity}`,
        }))}
      />
      {projects && (
        <Group
          name="Projects"
          figures={[
            {
              n: projects.active,
              name: noun(projects.active, 'active project'),
              href: projectsPath(org),
            },
            { n: projects.blocked, name: 'blocked', href: `${projectsPath(org)}?status=blocked` },
            { n: projects.atRisk, name: 'at risk', href: `${projectsPath(org)}?status=at-risk` },
            // Without the late ones, which the page starts with.
            {
              n: projects.tasks.unfinished,
              name: noun(projects.tasks.unfinished, 'unfinished task'),
              href: tasks(everyone),
            },
            {
              n: projects.tasks.dueSoon,
              name: `${noun(projects.tasks.dueSoon, 'task')} ending soon`,
              href: tasks({ ...everyone, dueSoon: 'true' }),
            },
          ]}
        />
      )}
      {people && (
        <Group
          name="People"
          figures={[
            { n: people.active, name: 'active', href: `${peoplePath(org)}?status=active` },
            { n: people.suspended, name: 'suspended', href: `${peoplePath(org)}?status=suspended` },
            {
              n: people.openInvitations,
              name: `${noun(people.openInvitations, 'invitation')} waiting`,
              href: `${peoplePath(org)}#invitations`,
            },
          ]}
        />
      )}
    </div>
  );
}

function Group({ name, figures }: { name: string; figures: Figure[] }) {
  return (
    <section aria-label={name} className="rounded-xl border border-line bg-panel p-2">
      <h2 className="px-3 pt-2 pb-1 text-xl">{name}</h2>
      <ul>
        {figures.map(({ n, name: what, href }) => (
          <li key={href}>
            <Link
              href={href}
              className="group flex min-h-11 items-center gap-2 rounded-lg px-3 transition-colors duration-150 hover:bg-line"
            >
              <span className="min-w-11 font-head text-xl font-semibold tabular-nums">{n}</span>{' '}
              {what}
              <ChevronRight
                aria-hidden="true"
                className="ml-auto size-4 shrink-0 text-soft transition duration-150 group-hover:translate-x-0.5 group-hover:text-blue"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
