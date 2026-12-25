'use client';

import { longText, organizations, type Invitation } from '@sentineldesk/contracts';
import { keepPreviousData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Moment } from '@/components/moment';
import { useAnnounce } from '@/components/announcer';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { LoadMore } from '@/components/load-more';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Cell, Row, Table } from '@/components/ui/table';
import { call } from '@/lib/api';
import { roleName } from '@/lib/format';
import { useAddress } from '@/lib/use-address';
import { useTyped } from '@/lib/use-typed';
import { count } from '@/lib/words';
import { useOrganization } from '../shell/organization';
import { dropInvitation, invitationsQuery, refreshInvitations } from './queries';

/** Up to this many are easy to read without a search. */
const handful = 5;

/** For admins: who has been invited and has not joined yet. */
export function Invitations() {
  const { slug: org } = useOrganization();
  const [address, change] = useAddress();
  const search = longText(120)
    .catch('')
    .parse(address.get('invited') ?? '');
  const [text, setText] = useTyped(search, (invited) => change({ invited }));
  const invitations = useInfiniteQuery({
    ...invitationsQuery(org, search),
    placeholderData: keepPreviousData,
  });
  const found = invitations.data;
  return (
    <section aria-labelledby="invitations" className="grid gap-4">
      <h2 id="invitations" className="text-xl">
        Waiting for an answer
      </h2>
      {found && (text || search || found.length > handful) && (
        <Input
          type="search"
          value={text}
          maxLength={120}
          onChange={(event) => setText(event.target.value)}
          placeholder="Search by email"
          aria-label="Search invitations by email"
          className="max-w-100"
        />
      )}
      {found ? (
        <>
          <InvitationList invitations={found} searched={search !== ''} />
          <LoadMore
            query={invitations}
            action="Show more invitations"
            end={`All ${count(found.length, 'invitation')} are shown.`}
          />
        </>
      ) : invitations.isError ? (
        <LoadProblem failure={invitations.error} retry={invitations.refetch} />
      ) : (
        <Loading what="Loading invitations" className="py-6" />
      )}
    </section>
  );
}

interface ListProps {
  invitations: Invitation[];
  searched: boolean;
}

function InvitationList({ invitations, searched }: ListProps) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const opener = useRef<HTMLElement>(null);
  const [revoking, setRevoking] = useState<Invitation>();

  if (!invitations.length)
    return (
      <p className="rounded-xl border border-line bg-panel px-4 py-5 text-soft">
        {searched
          ? 'No waiting invitation has this email.'
          : 'No invitations are waiting. People you invite are listed here until they join.'}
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
            <Cell label="Expires" className="columns:whitespace-nowrap">
              <Moment at={invitation.expiresAt} />
            </Cell>
            <Cell className="w-0 rows:ml-auto rows:w-auto rows:basis-auto max-sm:basis-full max-sm:pt-2">
              <Button
                look="quiet"
                aria-label={`Revoke the invitation for ${invitation.email}`}
                className="rows:w-full"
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
          onFailure={() => void refreshInvitations(client, org)}
          opener={opener}
          onClose={() => setRevoking(undefined)}
        >
          <p>The link sent to {revoking.email} stops working. You can invite them again later.</p>
        </ConfirmDialog>
      )}
    </>
  );
}
