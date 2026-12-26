'use client';

import { teams, type Team } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useAnnounce } from '@/components/announcer';
import { ConfirmDialog } from '@/components/confirm-dialog';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { count } from '@/lib/words';
import { useOrganization } from '@/lib/organization';
import { dropTeam, refreshTeams } from './queries';

interface Props {
  team: Team;
  opener: FocusTarget;
  onClose: () => void;
}

export function DeleteTeamDialog({ team: { id, name, members }, opener, onClose }: Props) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  return (
    <ConfirmDialog
      title={`Delete ${name}?`}
      action="Delete the team"
      held
      send={() => call(teams.remove, { params: { org, id } })}
      onDone={() => {
        dropTeam(client, org, id);
        refreshTeams(client, org);
        announce(`${name} is deleted.`);
      }}
      onFailure={() => refreshTeams(client, org)}
      opener={opener}
      onClose={onClose}
    >
      {members.length > 0 && (
        <p>
          {count(members.length, 'person', 'people')} will lose access to the projects they see only
          through this team.
        </p>
      )}
      <p>The people, projects and tasks stay. A deleted team can&apos;t be brought back.</p>
    </ConfirmDialog>
  );
}
