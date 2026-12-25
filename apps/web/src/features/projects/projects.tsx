'use client';

import { ProjectStatus } from '@sentineldesk/contracts';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { Empty } from '@/components/empty';
import { LoadMore } from '@/components/load-more';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { Segments } from '@/components/segments';
import { Button } from '@/components/ui/button';
import { projectsPath } from '@/lib/paths';
import { count, projectStatusName } from '@/lib/words';
import { useOrganization } from '../shell/organization';
import { NewProjectDialog } from './new-project-dialog';
import { ProjectCard } from './project-card';
import { projectsQuery } from './queries';

export function Projects() {
  const { slug: org, role } = useOrganization();
  const manages = role !== 'member';
  const status = ProjectStatus.catch('active').parse(useSearchParams().get('status'));
  const projects = useInfiniteQuery(projectsQuery(org, status));
  const [creating, setCreating] = useState(false);
  const newButton = useRef<HTMLButtonElement>(null);

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <PageTitle>Projects</PageTitle>
        {manages && (
          <Button ref={newButton} onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" className="size-5" />
            New project
          </Button>
        )}
      </header>
      <Segments
        label="Which projects"
        current={status}
        items={ProjectStatus.options.map((value) => ({
          value,
          name: projectStatusName[value],
          href: projectsPath(org) + (value === 'active' ? '' : `?status=${value}`),
        }))}
      />

      {projects.data ? (
        projects.data.length ? (
          <>
            <ul
              aria-label={`${projectStatusName[status]} projects`}
              className="animate-rise grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-4"
            >
              {projects.data.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </ul>
            <LoadMore
              query={projects}
              action="Show more projects"
              end={`${count(projects.data.length, 'project')} shown, that is all.`}
            />
          </>
        ) : (
          <NoProjects status={status} manages={manages} />
        )
      ) : projects.isError ? (
        <LoadProblem failure={projects.error} retry={projects.refetch} />
      ) : (
        <Loading what="Loading projects" />
      )}
      {creating && <NewProjectDialog opener={newButton} onClose={() => setCreating(false)} />}
    </div>
  );
}

function NoProjects({ status, manages }: { status: ProjectStatus; manages: boolean }) {
  switch (status) {
    case 'archived':
      return (
        <Empty art="folder" title="The archive is empty">
          Completed projects can be archived. They are kept here with their tasks and history.
        </Empty>
      );
    case 'completed':
      return (
        <Empty title="No completed projects">
          A project moves here when a manager or admin completes it.
        </Empty>
      );
    case 'active':
      return (
        <Empty title="No active projects">
          {manages
            ? 'Create a project, choose who works on it, then add its tasks.'
            : 'Projects appear here when a manager adds you to them.'}
        </Empty>
      );
  }
}
