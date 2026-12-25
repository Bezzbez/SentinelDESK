'use client';

import { projects, type Member, type ProjectDetails, type Team } from '@sentineldesk/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAnnounce } from '@/components/announcer';
import { Flag } from '@/components/flag';
import { FormDialog } from '@/components/form-dialog';
import { LoadingDialog } from '@/components/loading-dialog';
import { PickList, type Choice } from '@/components/pick-list';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { difference, withFormer } from '@/lib/lists';
import { projectsPath } from '@/lib/paths';
import { useOrganization } from '@/lib/organization';
import { usePeopleAndTeams } from '../teams/use-people-and-teams';
import { forgetWork, putProject } from '@/queries/work';

interface Props {
  project: ProjectDetails;
  opener: FocusTarget;
  onClose: () => void;
  onFailure: () => void;
}

export function AccessDialog(props: Props) {
  const { lists, failure, retry } = usePeopleAndTeams();
  if (!lists)
    return <LoadingDialog title="Manage access" failure={failure} retry={retry} {...props} />;
  return <AccessForm {...lists} {...props} />;
}

const idsOf = (list: { id: string }[]) => list.map(({ id }) => id);

function AccessForm({
  project,
  people,
  teams,
  opener,
  onClose,
  onFailure,
}: Props & { people: Member[]; teams: Team[] }) {
  const { slug: org, membershipId: me, role } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const router = useRouter();
  // The project may be loaded again while this is open. Only what this person changed is sent.
  const [before] = useState({ members: idsOf(project.members), teams: idsOf(project.teams) });
  const [picked, setMembers] = useState(before.members);
  const [chosenTeams, setChosenTeams] = useState(before.teams);
  // Someone else may have made another person the lead meanwhile, and a lead has to stay.
  const members = picked.includes(project.lead.id) ? picked : [...picked, project.lead.id];

  const change = useMutation({
    mutationFn: () => {
      const memberChange = difference(before.members, members);
      const teamChange = difference(before.teams, chosenTeams);
      return call(projects.changeAccess, {
        params: { org, project: project.slug },
        body: {
          addMembers: memberChange.added,
          removeMembers: memberChange.removed,
          addTeams: teamChange.added,
          removeTeams: teamChange.removed,
        },
      });
    },
    onSuccess: (saved) => {
      if (leaving) {
        forgetWork(client, org);
        announce(`Access saved. You can no longer see ${project.name}.`);
        router.replace(projectsPath(org));
        return;
      }
      putProject(client, org, saved);
      announce('Access saved.');
      onClose();
    },
    onError: onFailure,
  });

  const throughTeam = teams.some(
    (team) => chosenTeams.includes(team.id) && idsOf(team.members).includes(me),
  );
  const leaving = role !== 'admin' && !members.includes(me) && !throughTeam;
  const choices = withFormer<Choice>(people, project.members);

  return (
    <FormDialog
      title="Manage access"
      action="Save the access"
      pending={change.isPending || change.isSuccess}
      problem={change.error?.message}
      onSubmit={(event) => {
        event.preventDefault();
        if (!change.isPending) change.mutate();
      }}
      onClose={onClose}
      opener={opener}
    >
      <p className="text-soft">
        People who lose access keep their tasks here. Each one is marked, so that a manager can give
        it to someone else.
      </p>
      <PickList
        legend="People"
        none="Nobody else is here yet."
        choices={choices.map(({ id, name }) => ({
          id,
          name,
          fixed: id === project.lead.id ? 'Leads the project' : undefined,
        }))}
        chosen={members}
        onChange={setMembers}
      />
      <PickList
        legend="Teams"
        hint="Everyone in a chosen team can see the project. Admins see every project."
        none="No teams yet."
        choices={teams}
        chosen={chosenTeams}
        onChange={setChosenTeams}
      />
      <p role="status" className="empty:hidden">
        {leaving && <Flag Icon={TriangleAlert}>You will lose access to this project yourself</Flag>}
      </p>
    </FormDialog>
  );
}
