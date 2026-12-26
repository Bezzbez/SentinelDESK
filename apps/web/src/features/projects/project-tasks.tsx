'use client';

import type { ProjectDetails } from '@sentineldesk/contracts';
import { useInfiniteQuery } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { z } from 'zod';
import { Empty } from '@/components/empty';
import { Handoff } from '@/components/handoff';
import { LoadingRows } from '@/components/loading-rows';
import { Segments } from '@/components/segments';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { useAllPages } from '@/lib/use-all-pages';
import { projectPath } from '@/lib/paths';
import { count } from '@/lib/words';
import { useOrganization } from '@/lib/organization';
import { tasksQuery } from '@/queries/tasks';
import { TaskTable } from '../tasks/task-table';

/** Only the board needs the code that makes cards glide, so the other views do not wait for it. */
const Board = dynamic(() => import('../tasks/board').then(({ Board }) => Board), {
  loading: () => <LoadingRows what="Loading tasks" />,
});
/** Not on the server: its places are style attributes, which the browser refuses from there. */
const Timeline = dynamic(() => import('../tasks/timeline').then(({ Timeline }) => Timeline), {
  loading: () => <LoadingRows what="Loading tasks" />,
  ssr: false,
});

const views = { list: 'List', board: 'Board', timeline: 'Timeline' };
const View = z.enum(['list', 'board', 'timeline']).catch('list');

/** Every task of the project, in the view that the address names. */
export function ProjectTasks({ project }: { project: ProjectDetails }) {
  const { slug: org, role } = useOrganization();
  const view = View.parse(useSearchParams().get('view'));
  const query = useInfiniteQuery(tasksQuery(org, { project: project.slug, limit: 100 }));
  useAllPages(query);
  const { data: tasks, error, hasNextPage, isError, refetch, fetchNextPage } = query;
  // Tasks may be added while the rest is loading, so there can be more than the project said.
  const total = Math.max(project.tasks.total, tasks?.length ?? 0);

  return (
    <section aria-labelledby="tasks" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id="tasks" className="text-xl">
          Tasks
        </h2>
        <Segments
          label="View of the tasks"
          current={view}
          items={View.unwrap().options.map((value) => ({
            value,
            name: views[value],
            href: projectPath(org, project.slug) + (value === 'list' ? '' : `?view=${value}`),
          }))}
        />
      </div>

      {hasNextPage && (
        <p role="status" className="text-soft">
          {tasks?.length} of {count(total, 'task')} loaded.
          {!isError && ' Loading the rest.'}
        </p>
      )}
      {hasNextPage && isError && (
        <div className="grid justify-items-start gap-3">
          <Problem>{error.message}</Problem>
          <Button look="quiet" onClick={() => void fetchNextPage()}>
            Load the rest
          </Button>
        </div>
      )}

      <Handoff loading={<LoadingRows what="Loading tasks" />} failure={error} retry={refetch}>
        {tasks &&
          (!tasks.length ? (
            <Empty title="No tasks yet">
              {project.status !== 'active'
                ? 'This project ended without tasks.'
                : role === 'member'
                  ? 'A manager plans the work of this project here.'
                  : 'Use “New task” to plan the first piece of work, with an owner and an end date.'}
            </Empty>
          ) : (
            <div key={view} className="animate-rise min-w-0">
              {view === 'board' ? (
                <Board tasks={tasks} />
              ) : view === 'timeline' ? (
                <Timeline tasks={tasks} />
              ) : (
                <TaskTable tasks={tasks} />
              )}
            </div>
          ))}
      </Handoff>
    </section>
  );
}
