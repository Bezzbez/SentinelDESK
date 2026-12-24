'use client';

import { teams, type Member, type Team } from '@sentineldesk/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useAnnounce } from '@/components/announcer';
import { Flag } from '@/components/flag';
import { FormDialog } from '@/components/form-dialog';
import { LoadingDialog } from '@/components/loading-dialog';
import { PickList, type Choice } from '@/components/pick-list';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { difference, withFormer } from '@/lib/lists';
import { useOrganization } from '../shell/organization';
import { refreshTeams } from './queries';
import { usePeopleAndTeams } from './use-people-and-teams';

interface Props {
  team: Team;
  opener: FocusTarget;
  onClose: () => void;
}

export function TeamPeopleDialog(props: Props) {
  const { lists, failure, retry } = usePeopleAndTeams();
  if (!lists)
    return <LoadingDialog title="Change people" failure={failure} retry={retry} {...props} />;
  return <TeamPeopleForm people={lists.people} {...props} />;
}

function TeamPeopleForm({ team, people, opener, onClose }: Props & { people: Member[] }) {
  const { slug: org, membershipId: me, role } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  // The team may be loaded again while this is open. Only what this person changed is sent.
  const [before] = useState(team.members.map(({ id }) => id));
  const [chosen, setChosen] = useState(before);
  const choices = withFormer<Choice>(people, team.members);
  const leaving = role !== 'admin' && !chosen.includes(me);

  const change = useMutation({
    mutationFn: () => {
      const { added, removed } = difference(before, chosen);
      return call(teams.changeMembers, {
        params: { org, id: team.id },
        body: { add: added, remove: removed },
      });
    },
    onSuccess: ({ name }) => {
      announce(`The people in ${name} are saved.`);
      onClose();
    },
    onSettled: () => refreshTeams(client, org),
  });

  return (
    <FormDialog
      title={`People in ${team.name}`}
      action="Save the people"
      pending={change.isPending}
      problem={change.error?.message}
      onSubmit={(event) => {
        event.preventDefault();
        if (!change.isPending) change.mutate();
      }}
      onClose={onClose}
      opener={opener}
    >
      <p className="text-soft">
        They can see every project that this team has access to. Leaving the team ends the access
        that came only from it.
      </p>
      <PickList
        legend="People"
        none="Nobody else is here yet."
        choices={choices}
        chosen={chosen}
        onChange={setChosen}
      />
      <p role="status" className="empty:hidden">
        {leaving && (
          <Flag Icon={TriangleAlert}>You will not be able to change this team any more</Flag>
        )}
      </p>
    </FormDialog>
  );
}
