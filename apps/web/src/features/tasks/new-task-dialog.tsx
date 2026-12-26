'use client';

import { tasks, type ProjectDetails } from '@sentineldesk/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { useAnnounce } from '@/components/announcer';
import { FormDialog } from '@/components/form-dialog';
import { LoadingDialog } from '@/components/loading-dialog';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { todayIn } from '@/lib/days';
import { useApiForm } from '@/lib/use-api-form';
import { refreshWork } from '@/queries/work';
import { useOrganization } from '@/lib/organization';
import { organizationQuery } from '@/queries/organization';
import { TaskFields } from './task-fields';

interface Props {
  project: ProjectDetails;
  opener: FocusTarget;
  onClose: () => void;
  onFailure: () => void;
  /** Chooses the project, where the page does not say which one. */
  chooser?: ReactNode;
  /** Another project was chosen, and its people are not here yet. */
  waiting?: boolean;
}

/** The start date begins at today, which depends on the organization's time zone. */
export function NewTaskDialog(props: Props) {
  const { slug: org } = useOrganization();
  const organization = useQuery(organizationQuery(org));
  if (!organization.data)
    return (
      <LoadingDialog
        title="New task"
        failure={organization.error}
        retry={organization.refetch}
        {...props}
      />
    );
  return <NewTaskForm today={todayIn(organization.data.timeZone)} {...props} />;
}

function NewTaskForm({
  project,
  today,
  opener,
  onClose,
  onFailure,
  chooser,
  waiting = false,
}: Props & { today: string }) {
  const { slug: org, membershipId } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: tasks.create.body,
    defaultValues: {
      title: '',
      description: '',
      ownerId: membershipId,
      priority: 'normal',
      startsOn: today,
      endsOn: '',
    },
    send: (body) => call(tasks.create, { params: { org, project: project.slug }, body }),
    onDone: ({ title, owner }) => {
      void refreshWork(client, org);
      announce(`${owner.name} now owns the new task: ${title}`);
      onClose();
    },
    onFailure,
  });
  // Someone who cannot own a task in the chosen project is not in its list.
  const { people } = project;
  useEffect(() => {
    const owner = form.getValues('ownerId');
    if (people.some(({ id }) => id === owner)) return;
    const next = people.find(({ id }) => id === membershipId) ?? people[0];
    form.setValue('ownerId', next?.id ?? '');
  }, [people, membershipId, form]);
  return (
    <FormDialog
      title="New task"
      action="Create the task"
      pending={pending || waiting}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      {chooser}
      <TaskFields register={form.register} errors={errors} owners={project.people} />
    </FormDialog>
  );
}
