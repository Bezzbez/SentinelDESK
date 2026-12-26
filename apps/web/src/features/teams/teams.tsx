'use client';

import type { Team } from '@sentineldesk/contracts';
import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus, Trash2, UsersRound } from 'lucide-react';
import { useRef, useState } from 'react';
import { Empty } from '@/components/empty';
import { LoadProblem } from '@/components/load-problem';
import { LoadingRows } from '@/components/loading-rows';
import { RowMenu } from '@/components/row-menu';
import { Button } from '@/components/ui/button';
import { Cell, Row, Table } from '@/components/ui/table';
import { PeopleHeader } from '../people/people-header';
import { useOrganization, type MyOrganization } from '@/lib/organization';
import { DeleteTeamDialog } from './delete-team-dialog';
import { NewTeamDialog } from './new-team-dialog';
import { teamsQuery } from './queries';
import { RenameTeamDialog } from './rename-team-dialog';
import { TeamPeopleDialog } from './team-people-dialog';

type Action = 'rename' | 'people' | 'delete';

const details = {
  rename: { name: 'Rename', Icon: Pencil },
  people: { name: 'Change people', Icon: UsersRound },
  delete: { name: 'Delete', Icon: Trash2 },
};
const actions = ['rename', 'people', 'delete'] as const;

/** Managers change only the teams they are in: docs/decisions.md, D26. */
const canChange = (team: Team, { role, membershipId }: MyOrganization) =>
  role === 'admin' || (role === 'manager' && team.members.some(({ id }) => id === membershipId));

export function Teams() {
  const { slug: org, role } = useOrganization();
  const manages = role !== 'member';
  const { data, error, refetch } = useQuery(teamsQuery(org));
  const [creating, setCreating] = useState(false);
  const newButton = useRef<HTMLButtonElement>(null);

  return (
    <div className="grid grid-cols-1 gap-6">
      <PeopleHeader current="teams">
        {manages && (
          <Button ref={newButton} onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" className="size-5" />
            New team
          </Button>
        )}
      </PeopleHeader>
      {data ? (
        data.teams.length ? (
          <TeamTable teams={data.teams} />
        ) : (
          <Empty title="No teams yet">
            {manages
              ? 'Create a team to give several people access to a project at once.'
              : 'A team gives several people access to a project at once. Managers create them.'}
          </Empty>
        )
      ) : error ? (
        <LoadProblem failure={error} retry={refetch} />
      ) : (
        <LoadingRows what="Loading teams" />
      )}
      {creating && <NewTeamDialog opener={newButton} onClose={() => setCreating(false)} />}
    </div>
  );
}

function TeamTable({ teams }: { teams: Team[] }) {
  const organization = useOrganization();
  const [open, setOpen] = useState<{ id: string; action: Action }>();
  const opener = useRef<HTMLElement>(null);
  // Looked up again, so that an open dialog always has the latest version of the team.
  const team = teams.find(({ id }) => id === open?.id);
  const shared = team && { team, opener, onClose: () => setOpen(undefined) };
  const anyActions = teams.some((one) => canChange(one, organization));

  return (
    <>
      <Table label="Teams" columns={['Team', 'People', ...(anyActions ? ['Actions'] : [])]}>
        {teams.map((one) => (
          <Row key={one.id}>
            <Cell className="font-medium wrap-anywhere columns:w-2/5">{one.name}</Cell>
            <Cell label="People" className="wrap-anywhere">
              {one.members.length ? (
                one.members
                  .map(({ name, active }) => (active ? name : `${name} (suspended)`))
                  .join(', ')
              ) : (
                <span className="text-soft">Nobody yet</span>
              )}
            </Cell>
            {anyActions && (
              <Cell className="w-0 rows:ml-auto rows:w-auto rows:basis-auto max-sm:basis-full max-sm:pt-2">
                {canChange(one, organization) && (
                  <RowMenu
                    label={`Actions for ${one.name}`}
                    possible={actions}
                    details={details}
                    onAction={(action, trigger) => {
                      opener.current = trigger;
                      setOpen({ id: one.id, action });
                    }}
                  />
                )}
              </Cell>
            )}
          </Row>
        ))}
      </Table>
      {shared && open?.action === 'rename' && <RenameTeamDialog {...shared} />}
      {shared && open?.action === 'people' && <TeamPeopleDialog {...shared} />}
      {shared && open?.action === 'delete' && <DeleteTeamDialog {...shared} />}
    </>
  );
}
