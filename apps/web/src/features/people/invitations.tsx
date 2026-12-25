'use client';

import { organizations, type Invitation } from '@sentineldesk/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useAnnounce } from '@/components/announcer';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { Button } from '@/components/ui/button';
import { Cell, Row, Table } from '@/components/ui/table';
import { call } from '@/lib/api';
import { moment, roleName } from '@/lib/format';
import { useOrganization } from '../shell/organization';
import { dropInvitation, invitationsQuery } from './queries';

/** For admins: who has been invited and has not joined yet. */
export function Invitations() {
  const { slug: org } = useOrganization();
  const invitations = useQuery(invitationsQuery(org));
  return (
    <section aria-labelledby="invitations" className="grid gap-4">
      <h2 id="invitations" className="text-xl">
        Waiting for an answer
      </h2>
      {invitations.data ? (
        <InvitationList invitations={invitations.data.invitations} />
      ) : invitations.isError ? (
        <LoadProblem failure={invitations.error} retry={invitations.refetch} />
      ) : (
        <Loading what="Loading invitations" className="py-6" />
      )}
    </section>
  );
}

function InvitationList({ invitations }: { invitations: Invitation[] }) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const opener = useRef<HTMLElement>(null);
  const [revoking, setRevoking] = useState<Invitation>();

  if (!invitations.length)
    return (
      <p className="rounded-xl border border-line bg-panel px-4 py-5 text-soft">
        No invitations are waiting. People you invite are listed here until they join.
      </p>
    );
  return (
    <>
      <Table label="Invitations" columns={['Email', 'Role', 'Invited by', 'Expires', 'Actions']}>
        {invitations.map((invitation) => (
          <Row key={invitation.id}>
            <Cell className="font-medium wrap-anywhere">{invitation.email}</Cell>
            <Cell label="Role">{roleName[invitation.role]}</Cell>
            <Cell label="Invited by">{invitation.invitedBy ?? 'A platform admin'}</Cell>
            <Cell label="Expires" className="wide:whitespace-nowrap">
              {moment(invitation.expiresAt)}
            </Cell>
            <Cell className="w-0 max-wide:w-auto max-wide:pt-2">
              <Button
                look="quiet"
                aria-label={`Revoke the invitation for ${invitation.email}`}
                className="max-wide:w-full"
                onClick={(event) => {
                  opener.current = event.currentTarget;
                  setRevoking(invitation);
                }}
              >
                Revoke
              </Button>
            </Cell>
          </Row>
        ))}
      </Table>
      {revoking && (
        <ConfirmDialog
          title="Revoke this invitation?"
          action="Revoke the invitation"
          send={() => call(organizations.revokeInvitation, { params: { org, id: revoking.id } })}
          onDone={() => {
            dropInvitation(client, org, revoking.id);
            announce(`The invitation for ${revoking.email} no longer works.`);
          }}
          onFailure={() => void client.invalidateQueries(invitationsQuery(org))}
          opener={opener}
          onClose={() => setRevoking(undefined)}
        >
          <p>The link sent to {revoking.email} stops working. You can invite them again later.</p>
        </ConfirmDialog>
      )}
    </>
  );
}
