'use client';

import type { TaskDetails } from '@sentineldesk/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useRef, useState, type ReactNode } from 'react';
import { Moment } from '@/components/moment';
import { BackLink } from '@/components/back-link';
import { Late } from '@/components/flag';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { PageMissing } from '@/components/page-missing';
import { PageTitle } from '@/components/page-title';
import { Button } from '@/components/ui/button';
import { dayText } from '@/lib/days';
import { projectPath } from '@/lib/paths';
import { priorityName } from '@/lib/words';
import { useTabTitle } from '@/lib/use-tab-title';
import { LinkedFindings } from '../findings/linked-findings';
import { refreshWork } from '../projects/queries';
import { useOrganization } from '../shell/organization';
import { Comments } from './comments';
import { EditTaskDialog } from './edit-task-dialog';
import { History } from './history';
import { historyQuery, taskQuery } from './queries';
import { StatusSteps } from './status-steps';
import { Ends, Owner } from './task-parts';

export function TaskPage() {
  const { slug: org } = useOrganization();
  const { id } = useParams<{ id: string }>();
  const { data: task, error, refetch } = useQuery(taskQuery(org, id));
  useTabTitle(error?.status === 404 ? undefined : task?.title);

  // Also when it was here a moment ago: the person may have lost access meanwhile.
  if (error?.status === 404) return <PageMissing />;
  if (task) return <LoadedTask task={task} />;
  return (
    <>
      <PageTitle className="sr-only">Task</PageTitle>
      {error ? (
        <LoadProblem failure={error} retry={refetch} />
      ) : (
        <Loading what="Loading the task" />
      )}
    </>
  );
}

function LoadedTask({ task }: { task: TaskDetails }) {
  const { slug: org, role } = useOrganization();
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const opener = useRef<HTMLElement>(null);
  const { project, owner } = task;
  const active = project.status === 'active';
  const manages = role !== 'member' && active;
  const edit = (event: { currentTarget: HTMLElement }) => {
    opener.current = event.currentTarget;
    setEditing(true);
  };

  return (
    <div className="grid gap-6">
      <header className="grid gap-3">
        <BackLink href={projectPath(org, project.slug)}>{project.name}</BackLink>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="grid min-w-0 flex-[1_1_20rem] gap-2">
            <PageTitle className="wrap-anywhere">{task.title}</PageTitle>
            {task.late && <Late />}
          </div>
          {manages && (
            <Button look="quiet" aria-label="Edit the task" onClick={edit}>
              <Pencil aria-hidden="true" className="size-4" />
              Edit
            </Button>
          )}
        </div>
      </header>

      {!active && (
        <p className="rounded-xl border border-field bg-navy px-5 py-4">
          {project.name} is {project.status === 'archived' ? 'in the archive' : 'completed'}. Its
          tasks can&apos;t change until the project is reopened.
        </p>
      )}
      {!owner.active && active && (
        <section
          aria-label="Owner without access"
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-field bg-navy px-5 py-4"
        >
          <p className="min-w-0 flex-[1_1_18rem] wrap-anywhere">
            {owner.name} no longer has access to this project.{' '}
            {manages
              ? 'Give the task to someone else.'
              : 'A manager can give the task to someone else.'}
          </p>
          {manages && (
            <Button look="quiet" onClick={edit}>
              Choose a new owner
            </Button>
          )}
        </section>
      )}

      <StatusSteps task={task} />

      {/* Phones read from top to bottom. Wide screens put the details and the history beside. */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:grid-rows-[auto_1fr]">
        <section aria-labelledby="details" className="grid content-start gap-4 lg:col-start-2">
          <h2 id="details" className="text-xl">
            Details
          </h2>
          <dl className="grid grid-cols-2 gap-4 rounded-xl border border-line bg-panel p-5 sm:max-lg:grid-cols-4">
            <Detail name="Owner">
              <Owner owner={owner} />
            </Detail>
            <Detail name="Priority">{priorityName[task.priority]}</Detail>
            <Detail name="Starts">{dayText(task.startsOn)}</Detail>
            <Detail name="Ends">
              <Ends task={task} />
            </Detail>
            {task.doneAt && (
              <Detail name="Done">
                <Moment at={task.doneAt} />
              </Detail>
            )}
          </dl>
        </section>
        <div className="grid min-w-0 content-start gap-8 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <section aria-labelledby="description" className="grid gap-2">
            <h2 id="description" className="text-xl">
              Description
            </h2>
            <p className="max-w-prose wrap-anywhere whitespace-pre-line">
              {task.description || <span className="text-soft">No description.</span>}
            </p>
          </section>
          <LinkedFindings
            filters={{ task: task.id }}
            title="Findings this task fixes"
            none={null}
          />
          <Comments taskId={task.id} open={active} />
        </div>
        <History query={historyQuery(org, task.id)} />
      </div>

      {editing && (
        <EditTaskDialog
          task={task}
          opener={opener}
          onClose={() => setEditing(false)}
          // The page may be out of date: that is the usual reason for a refusal.
          onFailure={() => void refreshWork(client, org)}
        />
      )}
    </div>
  );
}

function Detail({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-soft">{name}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
