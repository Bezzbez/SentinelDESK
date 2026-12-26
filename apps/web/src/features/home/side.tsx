import { Severity, type Home, type Project } from '@sentineldesk/contracts';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChangingNumber } from '@/components/changing-number';
import { ProgressBar } from '@/components/progress';
import { SeverityName, severityStyle } from '@/components/severity';
import { cn } from '@/lib/cn';
import { findingsPath, peoplePath, projectPath, projectsPath, tasksPath } from '@/lib/paths';
import { useHydrated } from '@/lib/use-hydrated';
import { usePrepare } from '@/lib/use-prepare';
import { noun } from '@/lib/words';
import { ProjectState } from '../projects/facts';
import { projectQuery } from '@/queries/work';
import { useOrganization } from '@/lib/organization';
import { startFilters, toAddress, type Filters } from '../tasks/filters';
import { boxStyle } from './box';
import { Trend } from './trend';

interface Figure {
  n: number;
  name: ReactNode;
  /** The list that shows exactly these. */
  href: string;
}

/** How the projects go, and single numbers that each lead to the list they count. */
export function Side({ home }: { home: Home }) {
  const { mine, projects, people, findings, progress } = home;
  const { slug: org } = useOrganization();
  const tasks = (filters: Partial<Filters>) =>
    tasksPath(org) + toAddress({ ...startFilters, ...filters });
  const everyone = { owner: 'everyone' };

  return (
    <div className="animate-rise after-80 grid grid-cols-1 gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 sm:max-lg:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
      {(projects || progress.length > 0) && (
        <Group
          name="Active projects"
          picture={<ProjectProgress projects={progress} />}
          figures={
            projects
              ? [
                  {
                    n: projects.active,
                    name: noun(projects.active, 'active project'),
                    href: projectsPath(org),
                  },
                  {
                    n: projects.blocked,
                    name: 'blocked',
                    href: `${projectsPath(org)}?status=blocked`,
                  },
                  {
                    n: projects.atRisk,
                    name: 'at risk',
                    href: `${projectsPath(org)}?status=at-risk`,
                  },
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
                ]
              : []
          }
        />
      )}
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
        picture={<SeverityMix findings={findings} />}
        figures={Severity.options.map((severity) => ({
          n: findings[severity],
          name: <SeverityName severity={severity} />,
          href: `${findingsPath(org)}?severity=${severity}`,
        }))}
      />
      <Trend />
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
        className="grid gap-1.5 rounded-lg px-3 py-2.5 leading-snug transition-colors duration-150 hover:bg-line/60"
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

/**
 * The numbers below it as one bar. They say the same in words. The server cannot send its sizes:
 * the Content Security Policy refuses style attributes that did not come from a script.
 */
function SeverityMix({ findings }: Pick<Home, 'findings'>) {
  const hydrated = useHydrated();
  const total = Severity.options.reduce((sum, severity) => sum + findings[severity], 0);
  if (!total) return null;
  return (
    <div aria-hidden="true" className="flex gap-1 px-3 pt-1.5 pb-2">
      {Severity.options
        .filter((severity) => findings[severity])
        .map((severity) => (
          <span
            key={severity}
            style={hydrated ? { flexGrow: findings[severity] } : undefined}
            className={cn(
              'h-2 min-w-2 basis-0 rounded-full bg-current',
              severityStyle[severity],
              !hydrated && 'invisible',
            )}
          />
        ))}
    </div>
  );
}

interface GroupProps {
  name: string;
  picture?: ReactNode;
  figures: Figure[];
}

function Group({ name, picture, figures }: GroupProps) {
  return (
    <section aria-label={name} className={boxStyle}>
      <h2 className="px-3 pt-2 pb-1 text-xl">{name}</h2>
      {picture}
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] empty:hidden">
        {figures.map(({ n, name: what, href }) => (
          <li key={href} className="grid">
            <Link
              href={href}
              className="grid min-h-11 content-start rounded-lg px-3 py-1.5 leading-tight transition-colors duration-150 hover:bg-line"
            >
              <span className="font-head text-xl font-semibold tabular-nums">
                <ChangingNumber n={n} />
              </span>{' '}
              <span className="text-sm">{what}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
