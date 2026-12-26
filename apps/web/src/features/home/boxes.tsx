import { Severity, type Home, type Project } from '@sentineldesk/contracts';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChangingNumber } from '@/components/changing-number';
import { GlassIcon } from '@/components/glass-icon';
import { ProgressBar } from '@/components/progress';
import { severityStyle } from '@/components/severity';
import { cn } from '@/lib/cn';
import { findingsPath, peoplePath, projectPath, projectsPath, tasksPath } from '@/lib/paths';
import { buttonStyle } from '@/components/ui/button';
import { usePrepare } from '@/lib/use-prepare';
import { noun, severityName } from '@/lib/words';
import { ProjectState } from '../projects/facts';
import { projectQuery } from '@/queries/work';
import { useOrganization } from '@/lib/organization';
import { startFilters, toAddress, type Filters } from '../tasks/filters';
import { boxStyle } from './box';
import { TaskRows } from './task-rows';

interface Figure {
  n: number;
  name: string;
  /** The list that shows exactly these. */
  href: string;
}

/** The address of the task list with these filters. */
const useTasks = () => {
  const { slug: org } = useOrganization();
  return (filters: Partial<Filters>) => tasksPath(org) + toAddress({ ...startFilters, ...filters });
};
const everyone = { owner: 'everyone' };

/** Single numbers, each leading to the list it counts, and the tasks that end next. */
export function YourTasks({ home, withList }: { home: Home; withList: boolean }) {
  const { mine, projects, next } = home;
  const tasks = useTasks();
  return (
    <Box name="Your tasks">
      <Figures
        figures={[
          { n: mine.unfinished, name: 'unfinished', href: tasks({}) },
          // The late tasks above are the member's own, so this would say it twice.
          ...(projects ? [{ n: mine.late, name: 'late', href: tasks({ late: 'true' }) }] : []),
          { n: mine.dueSoon, name: 'ending soon', href: tasks({ dueSoon: 'true' }) },
        ]}
      />
      {withList &&
        (next.length ? (
          <TaskRows label="Your next tasks" tasks={next} />
        ) : (
          <div className="grid justify-items-start gap-3 px-3 pt-1 pb-3 text-sm text-soft">
            {mine.unfinished ? (
              <p>All your unfinished tasks are late.</p>
            ) : (
              <>
                <p>
                  You have no unfinished tasks. Tasks that you own appear here until they are done.
                </p>
                <Link href={tasks(everyone)} className={buttonStyle({ look: 'quiet' })}>
                  Show everyone&apos;s tasks
                </Link>
              </>
            )}
          </div>
        ))}
    </Box>
  );
}

/** How the projects go. */
export function ActiveProjects({ home: { projects, progress } }: { home: Home }) {
  const { slug: org } = useOrganization();
  const tasks = useTasks();
  return (
    <Box name="Active projects">
      {projects && (
        <Figures
          figures={[
            {
              n: projects.active,
              name: noun(projects.active, 'active project'),
              href: projectsPath(org),
            },
            { n: projects.blocked, name: 'blocked', href: `${projectsPath(org)}?status=blocked` },
            { n: projects.atRisk, name: 'at risk', href: `${projectsPath(org)}?status=at-risk` },
          ]}
        />
      )}
      <ProjectProgress projects={progress} />
      {projects && (
        // Without the late ones, which the page starts with.
        <Figures
          figures={[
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
    </Box>
  );
}

/** One crystal for each severity, the shape of a finding everywhere in the app. */
export function OpenFindings({ home: { findings } }: { home: Home }) {
  const { slug: org } = useOrganization();
  return (
    <Box name="Open findings">
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(3.6rem,1fr))]">
        {Severity.options.map((severity) => (
          <li key={severity} className="grid">
            <Link
              href={`${findingsPath(org)}?severity=${severity}`}
              className="grid justify-items-center rounded-lg px-1 pt-2 pb-2.5 text-center leading-tight transition-colors duration-fast hover:bg-line/60"
            >
              <span
                aria-hidden="true"
                className={cn(severityStyle[severity], !findings[severity] && 'opacity-35')}
              >
                <GlassIcon shape="finding" className="size-16" />
              </span>
              <span className="mt-1 font-head text-2xl font-semibold tabular-nums">
                <ChangingNumber n={findings[severity]} />
              </span>{' '}
              <span className={cn('text-sm font-medium', severityStyle[severity])}>
                {severityName[severity]}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Box>
  );
}

/** For admins only. */
export function People({ home: { people } }: { home: Home }) {
  const { slug: org } = useOrganization();
  if (!people) return null;
  return (
    <Box name="People">
      <Figures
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
    </Box>
  );
}

/** The projects in trouble first, as the API orders them. */
const ProjectProgress = ({ projects }: { projects: Project[] }) => (
  <ul className="empty:hidden">
    {projects.map((project) => (
      <ProjectRow key={project.id} project={project} />
    ))}
  </ul>
);

function ProjectRow({ project }: { project: Project }) {
  const { slug: org } = useOrganization();
  const { slug, name, tasks } = project;
  return (
    <li {...usePrepare(projectQuery(org, slug))}>
      <Link
        href={projectPath(org, slug)}
        className="grid gap-1.5 rounded-lg px-3 py-2.5 leading-snug transition-colors duration-fast hover:bg-line/60"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 font-medium wrap-anywhere">{name}</span>{' '}
          <span className="shrink-0 text-sm text-soft tabular-nums">
            <ChangingNumber n={tasks.done} /> of {tasks.total}
            <span className="sr-only"> tasks done</span>
          </span>
        </span>
        <ProgressBar done={tasks.done} total={tasks.total} />
        <span className="text-sm empty:hidden">
          <ProjectState project={project} />
        </span>
      </Link>
    </li>
  );
}

const Box = ({ name, children }: { name: string; children: ReactNode }) => (
  <section aria-label={name} className={boxStyle}>
    <h2 className="px-3 pt-2 pb-1 text-xl">{name}</h2>
    {children}
  </section>
);

const Figures = ({ figures }: { figures: Figure[] }) => (
  <ul className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))]">
    {figures.map(({ n, name, href }) => (
      <li key={href} className="grid">
        <Link
          href={href}
          className="grid min-h-11 content-start rounded-lg px-3 py-1.5 leading-tight transition-colors duration-fast hover:bg-line/60"
        >
          <span className="font-head text-2xl font-semibold tabular-nums">
            <ChangingNumber n={n} />
          </span>{' '}
          <span className="text-sm text-soft">{name}</span>
        </Link>
      </li>
    ))}
  </ul>
);
