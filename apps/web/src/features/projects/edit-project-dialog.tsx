'use client';

import { projects, type Person, type ProjectDetails } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useAnnounce } from '@/components/announcer';
import { ChangedMeanwhile } from '@/components/changed-meanwhile';
import { FormDialog } from '@/components/form-dialog';
import { LoadingDialog } from '@/components/loading-dialog';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { dayText } from '@/lib/days';
import { useApiForm } from '@/lib/use-api-form';
import { usePeople } from '@/queries/use-people';
import { useOrganization } from '@/lib/organization';
import { ProjectFields } from './project-fields';
import { projectQuery, putProject } from '@/queries/work';

interface Props {
  project: ProjectDetails;
  opener: FocusTarget;
  onClose: () => void;
  onFailure: () => void;
}

const schema = projects.create.body.pick({ name: true, summary: true, leadId: true, endsOn: true });
const valuesOf = ({ name, summary, lead, endsOn }: ProjectDetails) => ({
  name,
  summary,
  leadId: lead.id,
  endsOn,
});

/** Anyone can become the lead: the API gives them access in the same step. */
export function EditProjectDialog(props: Props) {
  const { people, failure, retry } = usePeople();
  if (!people)
    return <LoadingDialog title="Edit the project" failure={failure} retry={retry} {...props} />;
  return <EditProjectForm people={people} {...props} />;
}

function EditProjectForm({
  project,
  people,
  opener,
  onClose,
  onFailure,
}: Props & { people: Pick<Person, 'id' | 'name'>[] }) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const { form, errors, problem, theirs, pending, submit } = useApiForm({
    schema,
    defaultValues: valuesOf(project),
    version: project.version,
    send: (values, version) =>
      call(projects.update, {
        params: { org, project: project.slug },
        body: { ...values, version },
      }),
    onDone: (saved) => {
      putProject(client, org, saved);
      announce('Project saved.');
      onClose();
    },
    onFailure,
    newest: async () => {
      const now = await client.fetchQuery(projectQuery(org, project.slug));
      return { values: valuesOf(now), version: now.version };
    },
  });
  const { lead } = project;
  // Someone who was suspended can still be the lead until another person is chosen.
  const leads = people.some(({ id }) => id === lead.id) ? people : [lead, ...people];

  return (
    <FormDialog
      title="Edit the project"
      action="Save the project"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <ProjectFields register={form.register} errors={errors} leads={leads} />
      <ChangedMeanwhile
        changes={[
          ['Name', theirs.name],
          ['Summary', theirs.summary],
          ['Lead', theirs.leadId && lead.name],
          ['End date', theirs.endsOn && dayText(theirs.endsOn)],
        ]}
      />
    </FormDialog>
  );
}
