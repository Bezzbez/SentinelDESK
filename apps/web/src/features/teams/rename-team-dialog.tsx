'use client';

import { Name, teams, type Team } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useAnnounce } from '@/components/announcer';
import { ChangedMeanwhile } from '@/components/changed-meanwhile';
import { FormDialog } from '@/components/form-dialog';
import { Field, Input } from '@/components/ui/field';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { useOrganization } from '../shell/organization';
import { refreshTeams, teamsQuery } from './queries';

interface Props {
  team: Team;
  opener: FocusTarget;
  onClose: () => void;
}

const schema = z.strictObject({ name: Name });

export function RenameTeamDialog({ team, opener, onClose }: Props) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const { form, errors, problem, theirs, pending, submit } = useApiForm({
    schema,
    defaultValues: { name: team.name },
    send: ({ name }) =>
      call(teams.rename, { params: { org, id: team.id }, body: { name, version: team.version } }),
    onDone: ({ name }) => {
      refreshTeams(client, org);
      announce(`The team is now called ${name}.`);
      onClose();
    },
    onFailure: () => refreshTeams(client, org),
    newest: async () => {
      const now = await client.fetchQuery(teamsQuery(org));
      return { name: now.teams.find(({ id }) => id === team.id)?.name ?? team.name };
    },
  });
  return (
    <FormDialog
      title={`Rename ${team.name}`}
      action="Rename the team"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <Field label="Name" error={errors.name?.message}>
        {(control) => <Input {...control} {...form.register('name')} autoComplete="off" />}
      </Field>
      <ChangedMeanwhile changes={[['Name', theirs.name]]} />
    </FormDialog>
  );
}
