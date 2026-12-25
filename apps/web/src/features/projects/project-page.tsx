'use client';

import {
  nextProjectStatuses,
  type ProjectDetails,
  type ProjectStatus,
} from '@sentineldesk/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, CircleCheck, Pencil, Plus, RotateCcw, UsersRound } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { BackLink } from '@/components/back-link';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { Shared } from '@/components/page';
import { PageMissing } from '@/components/page-missing';
import { PageTitle } from '@/components/page-title';
import { RowMenu } from '@/components/row-menu';
import { Button } from '@/components/ui/button';
import { projectsPath } from '@/lib/paths';
import { useTabTitle } from '@/lib/use-tab-title';
import { LinkedFindings } from '../findings/linked-findings';
import { useOrganization } from '@/lib/organization';
import { NewTaskDialog } from '../tasks/new-task-dialog';
import { AccessDialog } from './access-dialog';
import { EditProjectDialog } from './edit-project-dialog';
import { ProjectFacts, ProjectState } from './facts';
import { ProjectPeople } from './project-people';
import { ProjectTasks } from './project-tasks';
import { projectQuery, refreshWork } from '@/queries/work';
import { StatusDialog } from './status-dialog';

type Action = 'task' | 'edit' | 'access' | ProjectStatus;

const actions = {
  edit: { name: 'Edit the project', Icon: Pencil },
  access: { name: 'Manage access', Icon: UsersRound },
  completed: { name: 'Complete the project', Icon: CircleCheck },
  archived: { name: 'Archive', Icon: Archive },
  active: { name: 'Reopen', Icon: RotateCcw },
};

export function ProjectPage() {
  const { slug: org } = useOrganization();
  const { project: slug } = useParams<{ project: string }>();
  const { data: project, error, refetch } = useQuery(projectQuery(org, slug));
  useTabTitle(error?.status === 404 ? undefined : project?.name);

  // Also when it was here a moment ago: the person may have lost access meanwhile.
  if (error?.status === 404) return <PageMissing />;
  return (
    // The key makes the loaded page arrive as a new one.
    <div key={project ? 'project' : 'loading'} className="grid gap-6">
      {project ? (
        <LoadedProject project={project} />
      ) : (
        <>
          <PageTitle className="sr-only">Project</PageTitle>
          {error ? (
            <LoadProblem failure={error} retry={refetch} />
          ) : (
            <Loading what="Loading the project" />
          )}
        </>
      )}
    </div>
  );
}

function LoadedProject({ project }: { project: ProjectDetails }) {
  const { slug: org, role } = useOrganization();
  const client = useQueryClient();
  const [open, setOpen] = useState<Action>();
  const opener = useRef<HTMLElement>(null);
  const manages = role !== 'member';
  const active = project.status === 'active';
  const steps = nextProjectStatuses[project.status];

  const ask = (action: Action, trigger: HTMLElement | null) => {
    opener.current = trigger;
    setOpen(action);
  };
  const shared = {
    project,
    opener,
    onClose: () => setOpen(undefined),
    // The page may be out of date: that is the usual reason for a refusal.
    onFailure: () => void refreshWork(client, org),
  };

  return (
    <>
      <header className="grid gap-3">
        <BackLink href={projectsPath(org)}>All projects</BackLink>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="grid min-w-0 flex-[1_1_20rem] gap-2">
            <PageTitle className="wrap-anywhere">
              <Shared name={`project-${project.slug}`}>
                <span className="inline-block">{project.name}</span>
              </Shared>
            </PageTitle>
            {project.summary && (
              <p className="max-w-prose wrap-anywhere whitespace-pre-line text-soft">
                {project.summary}
              </p>
            )}
            <ProjectState project={project} />
          </div>
          {manages && active && (
            <div className="flex flex-wrap gap-3">
              <RowMenu
                label={`Actions for ${project.name}`}
                spelledOut
                possible={['edit', 'access', ...steps] as const}
                details={actions}
                onAction={ask}
              />
              <Button onClick={(event) => ask('task', event.currentTarget)}>
                <Plus aria-hidden="true" className="size-5" />
                New task
              </Button>
            </div>
          )}
        </div>
      </header>

      {!active && (
        <section
          aria-label="This project has ended"
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-xl border border-field bg-navy px-5 py-4"
        >
          <p className="min-w-0 flex-[1_1_18rem]">
            {project.status === 'archived'
              ? 'This project is in the archive.'
              : 'This project is completed.'}{' '}
            Nothing in it can change until{' '}
            {manages ? 'you reopen it.' : 'a manager or admin reopens it.'}
          </p>
          {manages && (
            <div className="flex flex-wrap gap-3">
              {steps.map((status) => {
                const { name, Icon } = actions[status];
                return (
                  <Button
                    key={status}
                    look="quiet"
                    onClick={(event) => ask(status, event.currentTarget)}
                  >
                    <Icon aria-hidden="true" className="size-5" />
                    {name}
                  </Button>
                );
              })}
            </div>
          )}
        </section>
      )}

      <dl className="lit grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl p-5 max-sm:*:first:col-span-full sm:grid-cols-[2fr_1fr_1fr]">
        <ProjectFacts project={project} />
      </dl>
      <ProjectPeople project={project} />
      <ProjectTasks project={project} />
      <LinkedFindings
        filters={{ project: project.slug }}
        title="Findings"
        none="None of its tasks fixes a finding."
      />

      {open === 'task' && <NewTaskDialog {...shared} />}
      {open === 'edit' && <EditProjectDialog {...shared} />}
      {open === 'access' && <AccessDialog {...shared} />}
      {(open === 'completed' || open === 'archived' || open === 'active') && (
        <StatusDialog to={open} {...shared} />
      )}
    </>
  );
}
