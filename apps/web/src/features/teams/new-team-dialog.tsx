'use client';

import { teams, type Member } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useAnnounce } from '@/components/announcer';
import { FormDialog } from '@/components/form-dialog';
import { LoadingDialog } from '@/components/loading-dialog';
import { PickList } from '@/components/pick-list';
import { Field, Input } from '@/components/ui/field';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { useOrganization } from '../shell/organization';
import { refreshTeams } from './queries';
import { usePeopleAndTeams } from './use-people-and-teams';

interface Props {
  opener: FocusTarget;
  onClose: () => void;
}

export function NewTeamDialog(props: Props) {
  const { lists, failure, retry } = usePeopleAndTeams();
  if (!lists) return <LoadingDialog title="New team" failure={failure} retry={retry} {...props} />;
  return <NewTeamForm people={lists.people} {...props} />;
}

function NewTeamForm({ people, opener, onClose }: Props & { people: Member[] }) {
  const { slug: org, membershipId: me } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: teams.create.body,
    defaultValues: { name: '', memberIds: [me] },
    send: (body) => call(teams.create, { params: { org }, body }),
    onDone: ({ name }) => {
      refreshTeams(client, org);
      announce(`${name} is ready. Give it access to a project next.`);
      onClose();
    },
  });
  return (
    <FormDialog
      title="New team"
      action="Create the team"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <Field label="Name" error={errors.name?.message}>
        {(control) => <Input {...control} {...form.register('name')} autoComplete="off" />}
      </Field>
      <PickList
        legend="People"
        none="Nobody else is here yet."
        choices={people.map(({ id, name }) => ({
          id,
          name,
          fixed: id === me ? 'You create it' : undefined,
        }))}
        chosen={form.watch('memberIds') ?? []}
        onChange={(ids) => form.setValue('memberIds', ids)}
      />
    </FormDialog>
  );
}
