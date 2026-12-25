'use client';

import type { PlatformOrganization } from '@sentineldesk/contracts';
import { useRef, useState, type ComponentProps } from 'react';
import { Empty } from '@/components/empty';
import { LoadMore } from '@/components/load-more';
import { NoMatch } from '@/components/no-match';
import { Input } from '@/components/ui/field';
import { useTyped } from '@/lib/use-typed';
import { count } from '@/lib/words';
import { OrganizationDialog } from './organization-dialog';
import { OrganizationTable } from './organization-table';
import type { Action } from './state';

/** Up to this many are easy to read without a search. */
const handful = 5;

interface Props {
  /** The ones that were found, as far as they are loaded. */
  organizations: PlatformOrganization[];
  query: ComponentProps<typeof LoadMore>['query'] & { isPlaceholderData: boolean };
  search: string;
  onSearch: (search: string) => void;
}

export function OrganizationList({ organizations, query, search, onSearch }: Props) {
  const [text, setText] = useTyped(search, onSearch);
  const [open, setOpen] = useState<{ id: string; action: Action }>();
  const opener = useRef<HTMLElement>(null);

  const searching = text !== '' || search !== '';
  if (!organizations.length && !searching && !query.isPlaceholderData)
    return (
      <Empty title="No organizations yet">
        Create the first one and invite the person who will run it.
      </Empty>
    );

  // Looked up again, so that an open dialog always has the latest state.
  const chosen = organizations.find(({ id }) => id === open?.id);

  return (
    <section aria-label="All organizations" className="grid gap-4">
      {(searching || organizations.length > handful) && (
        <div className="flex flex-wrap items-center gap-3">
          <Input
            type="search"
            value={text}
            maxLength={120}
            onChange={(event) => setText(event.target.value)}
            placeholder="Search by name or address"
            aria-label="Search by name or address"
            className="max-w-100 flex-[1_1_15rem]"
          />
          <p role="status" className="text-sm text-soft">
            {query.isPlaceholderData
              ? 'Loading organizations'
              : (query.hasNextPage ? 'First ' : '') + count(organizations.length, 'organization')}
          </p>
        </div>
      )}
      {organizations.length ? (
        <>
          <OrganizationTable
            organizations={organizations}
            onAction={(organization, action, trigger) => {
              opener.current = trigger;
              setOpen({ id: organization.id, action });
            }}
          />
          <LoadMore
            query={query}
            action="Show more organizations"
            end={`All ${count(organizations.length, 'organization')} are shown.`}
          />
        </>
      ) : (
        <NoMatch
          title="No matching organizations"
          advice="Try another name or address."
          action="Show all organizations"
          onClear={() => onSearch('')}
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
