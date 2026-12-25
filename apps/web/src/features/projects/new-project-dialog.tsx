'use client';

import { projects, type Member, type Team } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useAnnounce } from '@/components/announcer';
import { FormDialog } from '@/components/form-dialog';
import { LoadingDialog } from '@/components/loading-dialog';
import { PickList } from '@/components/pick-list';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { projectPath } from '@/lib/paths';
import { useApiForm } from '@/lib/use-api-form';
import { useOrganization } from '@/lib/organization';
import { usePeopleAndTeams } from '../teams/use-people-and-teams';
import { ProjectFields } from './project-fields';
import { putProject } from '@/queries/work';

interface Props {
  opener: FocusTarget;
  onClose: () => void;
}

export function NewProjectDialog(props: Props) {
  const { lists, failure, retry } = usePeopleAndTeams();
  if (!lists)
    return <LoadingDialog title="New project" failure={failure} retry={retry} {...props} />;
  return <NewProjectForm {...lists} {...props} />;
}

function NewProjectForm({
  people,
  teams,
  opener,
  onClose,
}: Props & { people: Member[]; teams: Team[] }) {
  const { slug: org, membershipId: me } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const router = useRouter();
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: projects.create.body,
    defaultValues: {
      name: '',
      summary: '',
      leadId: me,
      endsOn: null,
      memberIds: [],
      teamIds: [],
    },
    send: (body) => call(projects.create, { params: { org }, body }),
    onDone: (created) => {
      putProject(client, org, created);
      announce(`${created.name} is ready. Add its first task.`);
      router.push(projectPath(org, created.slug));
    },
  });
  const [leadId, memberIds = [], teamIds = []] = form.watch(['leadId', 'memberIds', 'teamIds']);
  // The API adds these two by itself.
  const always = [...new Set([leadId, me])];

  return (
    <FormDialog
      title="New project"
      action="Create the project"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <ProjectFields register={form.register} errors={errors} leads={people} />
      <PickList
        legend="People"
        none="Nobody else is here yet."
        choices={people.map(({ id, name }) => ({
          id,
          name,
          fixed: id === leadId ? 'Leads the project' : id === me ? 'You create it' : undefined,
        }))}
        chosen={[...new Set([...always, ...memberIds])]}
        onChange={(ids) =>
          form.setValue(
            'memberIds',
            ids.filter((id) => !always.includes(id)),
          )
        }
      />
      <PickList
        legend="Teams"
        hint="Everyone in a chosen team can see the project. Admins see every project."
        none="No teams yet. You can add them later."
        choices={teams}
        chosen={teamIds}
        onChange={(ids) => form.setValue('teamIds', ids)}
      />
    </FormDialog>
  );
}
