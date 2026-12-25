import {
  organizations,
  type Member,
  type QueryInput,
  type ResponseOf,
} from '@sentineldesk/contracts';
import { infiniteQueryOptions, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { call } from '@/lib/api';
import { inPages, joinPages } from '@/lib/pages';

type MemberPages = InfiniteData<ResponseOf<typeof organizations.members>>;
type InvitationPages = InfiniteData<ResponseOf<typeof organizations.invitations>>;

const members = (org: string) => ['organization', org, 'members'];
const invitations = (org: string) => ['organization', org, 'invitations'];

export const membersQuery = (org: string, query: QueryInput<typeof organizations.members> = {}) =>
  infiniteQueryOptions({
    queryKey: [...members(org), query],
    queryFn: ({ pageParam }) =>
      call(organizations.members, { params: { org }, query: { ...query, cursor: pageParam } }),
    ...inPages,
    select: ({ pages }) => joinPages(pages.map((page) => page.members)),
  });

export const invitationsQuery = (org: string, search: string) =>
  infiniteQueryOptions({
    queryKey: [...invitations(org), search],
    queryFn: ({ pageParam }) =>
      call(organizations.invitations, {
        params: { org },
        query: { search: search || undefined, cursor: pageParam },
      }),
    ...inPages,
    select: ({ pages }) => joinPages(pages.map((page) => page.invitations)),
  });

export const refreshMembers = (client: QueryClient, org: string) =>
  client.invalidateQueries({ queryKey: members(org) });
export const refreshInvitations = (client: QueryClient, org: string) =>
  client.invalidateQueries({ queryKey: invitations(org) });

/** Shows a change everywhere at once, then asks for the lists again: filters may no longer fit. */
export function putMember(client: QueryClient, org: string, changed: Member) {
  client.setQueriesData<MemberPages>(
    { queryKey: members(org) },
    (old) =>
      old && {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          members: page.members.map((m) => (m.id === changed.id ? changed : m)),
        })),
      },
  );
  void refreshMembers(client, org);
}

export function dropInvitation(client: QueryClient, org: string, id: string) {
  client.setQueriesData<InvitationPages>(
    { queryKey: invitations(org) },
    (old) =>
      old && {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          invitations: page.invitations.filter((i) => i.id !== id),
        })),
      },
  );
  void refreshInvitations(client, org);
}
