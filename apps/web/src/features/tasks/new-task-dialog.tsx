'use client';

import { tasks, type ProjectDetails } from '@sentineldesk/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAnnounce } from '@/components/announcer';
import { FormDialog } from '@/components/form-dialog';
import { LoadingDialog } from '@/components/loading-dialog';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { todayIn } from '@/lib/days';
import { useApiForm } from '@/lib/use-api-form';
import { refreshWork } from '../projects/queries';
import { useOrganization } from '../shell/organization';
import { organizationQuery } from '../shell/queries';
import { TaskFields } from './task-fields';

interface Props {
  project: ProjectDetails;
  opener: FocusTarget;
  onClose: () => void;
  onFailure: () => void;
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

function NewTaskForm({ project, today, opener, onClose, onFailure }: Props & { today: string }) {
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
  return (
    <FormDialog
      title="New task"
      action="Create the task"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <TaskFields register={form.register} errors={errors} owners={project.people} />
    </FormDialog>
  );
}
