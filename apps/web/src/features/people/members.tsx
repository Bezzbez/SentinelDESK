'use client';

import { AccountStatus, longText, MemberSort, roles } from '@sentineldesk/contracts';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { LoadMore } from '@/components/load-more';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { NoMatch } from '@/components/no-match';
import { AboveTable, SortSelect } from '@/components/sort-select';
import { Filter, Input, Select } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { roleName } from '@/lib/format';
import type { Sorting } from '@/lib/sorting';
import { useAddress } from '@/lib/use-address';
import { useTyped } from '@/lib/use-typed';
import { count } from '@/lib/words';
import { useOrganization } from '../shell/organization';
import { MemberDialog, type MemberAction } from './member-dialog';
import { MembersTable } from './members-table';
import { membersQuery } from './queries';

const Status = AccountStatus.or(z.literal('all')).catch('all');
const Sort = MemberSort.catch('name');
const wordsForMembers = {
  name: 'Name, A to Z',
  '-name': 'Name, Z to A',
  role: 'Admins first',
  '-role': 'Members first',
};
const sortWords: Record<MemberSort, string> = {
  ...wordsForMembers,
  '-lastSeen': 'Latest sign-in',
  lastSeen: 'Oldest sign-in',
};

export function Members() {
  const { slug: org, role: myRole } = useOrganization();
  const [address, change] = useAddress();
  const search = longText(120)
    .catch('')
    .parse(address.get('search') ?? '');
  const [text, setText] = useTyped(search, (typed) => change({ search: typed }));
  const role = roles.find((name) => name === address.get('role')) ?? 'all';
  const [open, setOpen] = useState<{ id: string; action: MemberAction }>();
  const opener = useRef<HTMLElement>(null);

  // Members do not learn who is suspended.
  const withStatus = myRole !== 'member';
  const status = withStatus ? Status.parse(address.get('status')) : 'all';

  // Nor do they learn when anyone signed in.
  const asked = Sort.parse(address.get('sort'));
  const sort = !withStatus && asked.endsWith('lastSeen') ? 'name' : asked;
  const sorting: Sorting<MemberSort> = {
    sort,
    words: sortWords,
    onSort: (next) => change({ sort: next === 'name' ? '' : next }),
  };

  const members = useInfiniteQuery({
    ...membersQuery(org, {
      search: search || undefined,
      role: role === 'all' ? undefined : role,
      status: status === 'all' ? undefined : status,
      sort: sort === 'name' ? undefined : sort,
    }),
    placeholderData: keepPreviousData,
  });
  const found = members.data;
  // Looked up again, so that an open dialog always has the latest version of the person.
  const chosen = found?.find(({ id }) => id === open?.id);

  // This list arrives later and would push a linked section out of sight.
  const loaded = members.isSuccess;
  useEffect(() => {
    if (loaded && window.location.hash === '#invitations')
      document.getElementById('invitations')?.scrollIntoView();
  }, [loaded]);

  return (
    <section aria-label="Members" className="grid gap-4">
      <AboveTable>
        <div className="flex flex-wrap items-end gap-3">
          <Input
            type="search"
            value={text}
            maxLength={120}
            onChange={(event) => setText(event.target.value)}
            placeholder="Search people"
            aria-label="Search people"
            className="max-w-100 flex-[1_1_15rem]"
          />
          <Filter name="Role">
            <Select
              value={role}
              onChange={({ target: { value } }) => change({ role: value === 'all' ? '' : value })}
              aria-label="Role"
            >
              <option value="all">All roles</option>
              {roles.map((name) => (
                <option key={name} value={name}>
                  {roleName[name]}
                </option>
              ))}
            </Select>
          </Filter>
          {withStatus && (
            <Filter name="Status">
              <Select
                value={status}
                onChange={({ target: { value } }) =>
                  change({ status: value === 'all' ? '' : value })
                }
                aria-label="Status"
              >
                <option value="all">Every status</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </Select>
            </Filter>
          )}
          <SortSelect {...sorting} words={withStatus ? sortWords : wordsForMembers} />
          <p role="status" className="text-sm text-soft">
            {members.isPlaceholderData
              ? 'Loading people'
              : found &&
                (members.hasNextPage ? 'First ' : '') + count(found.length, 'person', 'people')}
          </p>
        </div>
      </AboveTable>

      {found ? (
        <div
          className={cn(
            'animate-rise grid gap-4 transition-opacity duration-150',
            members.isPlaceholderData && 'opacity-60',
          )}
        >
          {found.length ? (
            <>
              <MembersTable
                members={found}
                sorting={sorting}
                onAction={(member, action, trigger) => {
                  opener.current = trigger;
                  setOpen({ id: member.id, action });
                }}
              />
              <LoadMore
                query={members}
                action="Show more people"
                end={`All ${count(found.length, 'person', 'people')} are shown.`}
              />
            </>
          ) : (
            <NoMatch
              title="No matching people"
              advice="Try another name or fewer filters."
              action="Show everyone"
              onClear={() => change({ search: '', role: '', status: '' })}
            />
          )}
        </div>
      ) : members.isError ? (
        <LoadProblem failure={members.error} retry={members.refetch} />
      ) : (
        <Loading what="Loading people" />
      )}
      {open && chosen && (
        <MemberDialog
          member={chosen}
          action={open.action}
          opener={opener}
          onClose={() => setOpen(undefined)}
        />
      )}
    </section>
  );
}
