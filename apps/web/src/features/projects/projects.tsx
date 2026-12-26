'use client';

import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { Empty } from '@/components/empty';
import { LoadMore } from '@/components/load-more';
import { Handoff } from '@/components/handoff';
import { LoadingRows } from '@/components/loading-rows';
import { NoMatch } from '@/components/no-match';
import { PageTitle } from '@/components/page-title';
import { SearchInput } from '@/components/search-input';
import { Segments } from '@/components/segments';
import { Button } from '@/components/ui/button';
import { addressOf } from '@/lib/address';
import { cn } from '@/lib/cn';
import { useTyped } from '@/lib/use-typed';
import { projectsPath } from '@/lib/paths';
import { count, projectStatusName } from '@/lib/words';
import { useOrganization } from '@/lib/organization';
import { NewProjectDialog } from './new-project-dialog';
import { ProjectCard } from './project-card';
import { projectsQuery, type ProjectList } from '@/queries/work';

const lists: { value: ProjectList; name: string }[] = [
  { value: 'active', name: projectStatusName.active },
  { value: 'blocked', name: 'Blocked' },
  { value: 'at-risk', name: 'At risk' },
  { value: 'completed', name: projectStatusName.completed },
  { value: 'archived', name: projectStatusName.archived },
];

export function Projects() {
  const { slug: org, role } = useOrganization();
  const manages = role !== 'member';
  const params = useSearchParams();
  const wanted = params.get('status');
  const search = (params.get('search') ?? '').trim().slice(0, 120);
  const list = lists.find(({ value }) => value === wanted) ?? lists[0]!;
  const projects = useInfiniteQuery({
    ...projectsQuery(org, list.value, search),
    placeholderData: search ? keepPreviousData : undefined,
  });
  const pathTo = (status: string, text: string) =>
    projectsPath(org) + addressOf({ status, search: text }, { status: 'active', search: '' });
  const find = (text: string) => window.history.replaceState(null, '', pathTo(list.value, text));
  const [text, setText] = useTyped(search, find);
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
        current={list.value}
        items={lists.map(({ value, name }) => ({
          value,
          name,
          href: pathTo(value, search),
        }))}
      />

      <SearchInput
        text={text}
        onText={setText}
        placeholder="Search by name or summary"
        label="Search projects by name or summary"
      />

      <Handoff
        className="gap-6"
        loading={<LoadingRows what="Loading projects" />}
        failure={projects.error}
        retry={projects.refetch}
      >
        {projects.data &&
          (projects.data.length ? (
            <>
              <ul
                aria-label={list.value === 'at-risk' ? 'Projects at risk' : `${list.name} projects`}
                className={cn(
                  'animate-rise grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-4 transition-opacity duration-fast',
                  projects.isPlaceholderData && 'opacity-60',
                )}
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
          ) : search ? (
            <NoMatch
              title="No matching projects"
              advice="Try another word, or look in another list."
              action="Show all of this list"
              onClear={() => find('')}
            />
          ) : (
            <NoProjects list={list.value} manages={manages} />
          ))}
      </Handoff>
      {creating && <NewProjectDialog opener={newButton} onClose={() => setCreating(false)} />}
    </div>
  );
}

function NoProjects({ list, manages }: { list: ProjectList; manages: boolean }) {
  switch (list) {
    case 'at-risk':
      return (
        <Empty title="No projects at risk">
          An active project appears here while one of its tasks is late, or while a finding is due
          before the task that fixes it ends.
        </Empty>
      );
    case 'blocked':
      return (
        <Empty title="No blocked projects">
          A project appears here while one of its tasks fixes a critical finding that is still open.
        </Empty>
      );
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
