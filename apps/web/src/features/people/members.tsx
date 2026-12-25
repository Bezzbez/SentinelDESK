'use client';

import { AccountStatus, roles, type Role } from '@sentineldesk/contracts';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { LoadMore } from '@/components/load-more';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { NoMatch } from '@/components/no-match';
import { Input, Select } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { roleName } from '@/lib/format';
import { useTyped } from '@/lib/use-typed';
import { count } from '@/lib/words';
import { useOrganization } from '../shell/organization';
import { MemberDialog, type MemberAction } from './member-dialog';
import { MembersTable } from './members-table';
import { membersQuery } from './queries';

const Status = AccountStatus.or(z.literal('all')).catch('all');

export function Members() {
  const { slug: org, role: myRole } = useOrganization();
  const [search, setSearch] = useState('');
  const [text, setText] = useTyped(search, setSearch);
  const [role, setRole] = useState<Role | 'all'>('all');
  const [open, setOpen] = useState<{ id: string; action: MemberAction }>();
  const opener = useRef<HTMLElement>(null);

  // Members do not learn who is suspended.
  const withStatus = myRole !== 'member';
  // In the address, because the home page links to each status.
  const wanted = Status.parse(useSearchParams().get('status'));
  const status = withStatus ? wanted : 'all';
  const showStatus = (next: z.infer<typeof Status>) =>
    window.history.replaceState(
      null,
      '',
      window.location.pathname + (next === 'all' ? '' : `?status=${next}`),
    );

  const members = useInfiniteQuery({
    ...membersQuery(org, {
      search: search || undefined,
      role: role === 'all' ? undefined : role,
      status: status === 'all' ? undefined : status,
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
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          value={text}
          maxLength={120}
          onChange={(event) => setText(event.target.value)}
          placeholder="Search people"
          aria-label="Search people"
          className="max-w-100 flex-[1_1_15rem]"
        />
        <Select
          value={role}
          onChange={(event) => setRole(roles.find((name) => name === event.target.value) ?? 'all')}
          aria-label="Role"
          className="w-auto"
        >
          <option value="all">All roles</option>
          {roles.map((name) => (
            <option key={name} value={name}>
              {roleName[name]}
            </option>
          ))}
        </Select>
        {withStatus && (
          <Select
            value={status}
            onChange={(event) => showStatus(Status.parse(event.target.value))}
            aria-label="Status"
            className="w-auto"
          >
            <option value="all">Every status</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </Select>
        )}
        <p role="status" className="text-sm text-soft">
          {members.isPlaceholderData
            ? 'Loading people'
            : found &&
              (members.hasNextPage ? 'First ' : '') + count(found.length, 'person', 'people')}
        </p>
      </div>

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
              onClear={() => {
                setSearch('');
                setRole('all');
                showStatus('all');
              }}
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
