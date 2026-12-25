'use client';

import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { Empty } from '@/components/empty';
import { LoadMore } from '@/components/load-more';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { NoMatch } from '@/components/no-match';
import { PageTitle } from '@/components/page-title';
import { Button } from '@/components/ui/button';
import { count } from '@/lib/words';
import { cn } from '@/lib/cn';
import { useOrganization } from '../shell/organization';
import { readFilters, startFilters, toAddress, toQuery, type Filters } from './filters';
import { tasksQuery } from './queries';
import { TaskFilters } from './task-filters';
import { TaskTable } from './task-table';

/** Tasks across all projects. The filters live in the address, so a view can be kept or shared. */
export function Tasks() {
  const { slug: org } = useOrganization();
  const filters = readFilters(useSearchParams());
  const tasks = useInfiniteQuery({
    ...tasksQuery(org, toQuery(filters)),
    placeholderData: keepPreviousData,
  });
  const found = tasks.data;

  const show = (next: Filters) =>
    window.history.replaceState(null, '', window.location.pathname + toAddress(next));
  const change = (changed: Partial<Filters>) => show({ ...filters, ...changed });

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageTitle>Tasks</PageTitle>
      <div className="grid grid-cols-1 gap-4">
        <TaskFilters filters={filters} onChange={change} />
        <p role="status" className="text-sm text-soft">
          {tasks.isPlaceholderData
            ? 'Loading tasks'
            : found && (tasks.hasNextPage ? 'First ' : '') + count(found.length, 'task')}
        </p>
        {found ? (
          <div
            className={cn(
              'animate-rise grid gap-4 transition-opacity duration-150',
              tasks.isPlaceholderData && 'opacity-60',
            )}
          >
            {found.length ? (
              <>
                <TaskTable tasks={found} withProject />
                <LoadMore
                  query={tasks}
                  action="Show more tasks"
                  end={`All ${count(found.length, 'task')} are shown.`}
                />
              </>
            ) : toAddress(filters) ? (
              <NoMatch
                title="No matching tasks"
                advice="Try another title or fewer filters."
                action="Show my unfinished tasks"
                onClear={() => show(startFilters)}
              />
            ) : (
              <Empty
                title="You have no unfinished tasks"
                action={
                  <Button look="quiet" onClick={() => change({ owner: 'everyone' })}>
                    Show everyone&apos;s tasks
                  </Button>
                }
              >
                Tasks that you own appear here until they are done.
              </Empty>
            )}
          </div>
        ) : tasks.isError ? (
          <LoadProblem failure={tasks.error} retry={tasks.refetch} />
        ) : (
          <Loading what="Loading tasks" />
        )}
      </div>
    </div>
  );
}
