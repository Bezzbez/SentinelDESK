'use client';

import { tasks as tasksApi } from '@sentineldesk/contracts';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { Download } from '@/components/download';
import { Empty } from '@/components/empty';
import { LoadMore } from '@/components/load-more';
import { Handoff } from '@/components/handoff';
import { LoadingRows } from '@/components/loading-rows';
import { NoMatch } from '@/components/no-match';
import { PageTitle } from '@/components/page-title';
import { Button } from '@/components/ui/button';
import { download } from '@/lib/api';
import { cn } from '@/lib/cn';
import { count } from '@/lib/words';
import { useOrganization } from '@/lib/organization';
import { readFilters, sortWords, startFilters, toAddress, toQuery, type Filters } from './filters';
import { tasksQuery } from '@/queries/tasks';
import { NewTaskAnywhereDialog } from './new-task-anywhere-dialog';
import { TaskFilters } from './task-filters';
import { TaskTable } from './task-table';

/** Tasks across all projects. The filters live in the address, so a view can be kept or shared. */
export function Tasks() {
  const { slug: org, role } = useOrganization();
  const filters = readFilters(useSearchParams());
  const query = toQuery(filters);
  const tasks = useInfiniteQuery({
    ...tasksQuery(org, query),
    placeholderData: keepPreviousData,
  });
  const found = tasks.data;
  const [adding, setAdding] = useState(false);
  const newButton = useRef<HTMLButtonElement>(null);

  const show = (next: Filters) =>
    window.history.replaceState(null, '', window.location.pathname + toAddress(next));
  const change = (changed: Partial<Filters>) => show({ ...filters, ...changed });

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <PageTitle>Tasks</PageTitle>
        {role !== 'member' && (
          <Button ref={newButton} onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" className="size-5" />
            New task
          </Button>
        )}
      </div>
      <div className="grid grid-cols-1 gap-4">
        <TaskFilters filters={filters} onChange={change} />
        <Download
          query={query}
          what="task"
          hidden={!found?.length}
          get={(shown, on) => download(tasksApi.export, { params: { org }, query: shown }, on)}
        >
          <p role="status" className="text-sm text-soft">
            {tasks.isPlaceholderData
              ? 'Loading tasks'
              : found && (tasks.hasNextPage ? 'First ' : '') + count(found.length, 'task')}
          </p>
        </Download>
        <Handoff
          loading={<LoadingRows what="Loading tasks" />}
          failure={tasks.error}
          retry={tasks.refetch}
        >
          {found && (
            <div
              className={cn(
                'animate-rise grid gap-4 transition-opacity duration-fast',
                tasks.isPlaceholderData && 'opacity-60',
              )}
            >
              {found.length ? (
                <>
                  <TaskTable
                    tasks={found}
                    withProject
                    sorting={{
                      sort: filters.sort,
                      words: sortWords,
                      onSort: (sort) => change({ sort }),
                    }}
                  />
                  <LoadMore
                    query={tasks}
                    action="Show more tasks"
                    end={`All ${count(found.length, 'task')} are shown.`}
                  />
                </>
              ) : toAddress({ ...filters, sort: startFilters.sort }) ? (
                <NoMatch
                  title="No matching tasks"
                  advice="Try another title or fewer filters."
                  action="Show my unfinished tasks"
                  onClear={() => show({ ...startFilters, sort: filters.sort })}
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
          )}
        </Handoff>
      </div>
      {adding && (
        <NewTaskAnywhereDialog
          opener={newButton}
          onClose={() => setAdding(false)}
          onFailure={() => void tasks.refetch()}
        />
      )}
    </div>
  );
}
