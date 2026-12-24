'use client';

import type { PlatformOrganization } from '@sentineldesk/contracts';
import { useRef, useState } from 'react';
import { NoMatch } from '@/components/no-match';
import { Input } from '@/components/ui/field';
import { matchesWords } from '@/lib/match-words';
import { OrganizationDialog } from './organization-dialog';
import { OrganizationTable } from './organization-table';
import type { Action } from './state';

/** Up to this many are easy to read without a search. */
const handful = 5;

export function OrganizationList({ organizations }: { organizations: PlatformOrganization[] }) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<{ id: string; action: Action }>();
  const opener = useRef<HTMLElement>(null);

  if (!organizations.length)
    return (
      <div className="grid justify-items-center gap-3 px-4 pb-10 text-center">
        <div aria-hidden="true" className="empty-art size-56" />
        <h2 className="text-xl">No organizations yet</h2>
        <p className="text-soft">Create the first one and invite the person who will run it.</p>
      </div>
    );

  const shown = organizations.filter(({ name, slug }) => matchesWords(`${name} ${slug}`, search));
  // Looked up again, so that an open dialog always has the latest state.
  const chosen = organizations.find(({ id }) => id === open?.id);

  return (
    <section aria-label="All organizations" className="grid gap-4">
      {organizations.length > handful && (
        <div className="flex flex-wrap items-center gap-3">
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name or address"
            aria-label="Search by name or address"
            className="max-w-100 flex-[1_1_15rem]"
          />
          <p role="status" className="text-sm text-soft">
            {shown.length === organizations.length
              ? `${organizations.length} organizations`
              : `${shown.length} of ${organizations.length} organizations`}
          </p>
        </div>
      )}
      {shown.length ? (
        <OrganizationTable
          organizations={shown}
          onAction={(organization, action, trigger) => {
            opener.current = trigger;
            setOpen({ id: organization.id, action });
          }}
        />
      ) : (
        <NoMatch
          title="No matching organizations"
          advice="Try another name or address."
          action="Show all organizations"
          onClear={() => setSearch('')}
        />
      )}
      {open && chosen && (
        <OrganizationDialog
          organization={chosen}
          action={open.action}
          opener={opener}
          onClose={() => setOpen(undefined)}
        />
      )}
    </section>
  );
}
