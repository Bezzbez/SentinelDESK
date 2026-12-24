import { organizations, type Member, type ResponseOf } from '@sentineldesk/contracts';
import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { call } from '@/lib/api';

type Members = ResponseOf<typeof organizations.members>;
type Invitations = ResponseOf<typeof organizations.invitations>;

export const membersQuery = (org: string) =>
  queryOptions({
    queryKey: ['organization', org, 'members'],
    queryFn: () => call(organizations.members, { params: { org } }),
  });

export const invitationsQuery = (org: string) =>
  queryOptions({
    queryKey: ['organization', org, 'invitations'],
    queryFn: () => call(organizations.invitations, { params: { org } }),
  });

export function putMember(client: QueryClient, org: string, changed: Member) {
  client.setQueryData<Members>(
    membersQuery(org).queryKey,
    (old) => old && { members: old.members.map((m) => (m.id === changed.id ? changed : m)) },
  );
}

export function dropInvitation(client: QueryClient, org: string, id: string) {
  client.setQueryData<Invitations>(
    invitationsQuery(org).queryKey,
    (old) => old && { invitations: old.invitations.filter((i) => i.id !== id) },
  );
}
