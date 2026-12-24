'use client';

import { tasks, type ProjectDetails, type TaskDetails } from '@sentineldesk/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAnnounce } from '@/components/announcer';
import { ChangedMeanwhile } from '@/components/changed-meanwhile';
import { FormDialog } from '@/components/form-dialog';
import { LoadingDialog } from '@/components/loading-dialog';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { dayText } from '@/lib/days';
import { withFormer } from '@/lib/lists';
import { useApiForm } from '@/lib/use-api-form';
import { priorityName } from '@/lib/words';
import { projectQuery } from '../projects/queries';
import { useOrganization } from '../shell/organization';
import { putTask, taskQuery } from './queries';
import { TaskFields } from './task-fields';

interface Props {
  task: TaskDetails;
  opener: FocusTarget;
  onClose: () => void;
  onFailure: () => void;
}

/** The project knows who can own a task in it. */
export function EditTaskDialog(props: Props) {
  const { slug: org } = useOrganization();
  const project = useQuery(projectQuery(org, props.task.project.slug));
  if (!project.data)
    return (
      <LoadingDialog
        title="Edit the task"
        failure={project.error}
        retry={project.refetch}
        {...props}
      />
    );
  return <EditTaskForm people={project.data.people} {...props} />;
}

const valuesOf = ({ title, description, owner, priority, startsOn, endsOn }: TaskDetails) => ({
  title,
  description,
  ownerId: owner.id,
  priority,
  startsOn,
  endsOn,
});

function EditTaskForm({
  task,
  people,
  opener,
  onClose,
  onFailure,
}: Props & Pick<ProjectDetails, 'people'>) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const { form, errors, problem, theirs, pending, submit } = useApiForm({
    schema: tasks.create.body,
    defaultValues: valuesOf(task),
    version: task.version,
    send: (values, version) =>
      call(tasks.update, {
        params: { org, id: task.id },
        body: { ...values, version },
      }),
    onDone: (saved) => {
      putTask(client, org, saved);
      announce('Task saved.');
      onClose();
    },
    onFailure,
    newest: async () => {
      const now = await client.fetchQuery(taskQuery(org, task.id));
      return { values: valuesOf(now), version: now.version };
    },
  });

  return (
    <FormDialog
      title="Edit the task"
      action="Save the task"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <TaskFields
        register={form.register}
        errors={errors}
        owners={withFormer(people, [task.owner])}
      />
      <ChangedMeanwhile
        changes={[
          ['Title', theirs.title],
          ['Description', theirs.description],
          ['Owner', theirs.ownerId && task.owner.name],
          ['Priority', theirs.priority && priorityName[theirs.priority]],
          ['Start date', theirs.startsOn && dayText(theirs.startsOn)],
          ['End date', theirs.endsOn && dayText(theirs.endsOn)],
        ]}
      />
    </FormDialog>
  );
}
