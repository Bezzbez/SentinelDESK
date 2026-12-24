'use client';

import { projects, type ProjectDetails } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useAnnounce } from '@/components/announcer';
import { ChangedMeanwhile } from '@/components/changed-meanwhile';
import { FormDialog } from '@/components/form-dialog';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { dayText } from '@/lib/days';
import { useApiForm } from '@/lib/use-api-form';
import { useOrganization } from '../shell/organization';
import { ProjectFields } from './project-fields';
import { projectQuery, putProject } from './queries';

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

export function EditProjectDialog({ project, opener, onClose, onFailure }: Props) {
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
  const { people, lead } = project;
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
