'use client';

import { AccountStatus, roles, type Member } from '@sentineldesk/contracts';
import { useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { z } from 'zod';
import { NoMatch } from '@/components/no-match';
import { Input, Select } from '@/components/ui/field';
import { roleName } from '@/lib/format';
import { filterMembers, type RoleFilter, type StatusFilter } from './filter-members';
import { MemberDialog, type MemberAction } from './member-dialog';
import { MembersTable } from './members-table';

const Status = AccountStatus.or(z.literal('all')).catch('all');

export function Members({ members }: { members: Member[] }) {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<RoleFilter>('all');
  const [open, setOpen] = useState<{ id: string; action: MemberAction }>();
  const opener = useRef<HTMLElement>(null);

  // The API sends the status only to people who may see it.
  const withStatus = members.some(({ status }) => status !== undefined);
  // In the address, because the home page links to each status.
  const wanted = Status.parse(useSearchParams().get('status'));
  const status = withStatus ? wanted : 'all';
  const showStatus = (next: StatusFilter) =>
    window.history.replaceState(
      null,
      '',
      window.location.pathname + (next === 'all' ? '' : `?status=${next}`),
    );

  const shown = filterMembers(members, search, role, status);
  // Looked up again, so that an open dialog always has the latest version of the person.
  const chosen = members.find(({ id }) => id === open?.id);

  return (
    <section aria-label="Members" className="animate-rise grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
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
          {shown.length === members.length
            ? `${members.length} ${members.length === 1 ? 'person' : 'people'}`
            : `${shown.length} of ${members.length} people`}
        </p>
      </div>

      {shown.length ? (
        <MembersTable
          members={shown}
          onAction={(member, action, trigger) => {
            opener.current = trigger;
            setOpen({ id: member.id, action });
          }}
        />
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
