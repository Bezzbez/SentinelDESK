'use client';

import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { Handoff } from '@/components/handoff';
import { LoadingRows } from '@/components/loading-rows';
import { PageMissing } from '@/components/page-missing';
import { PageTitle } from '@/components/page-title';
import { Button } from '@/components/ui/button';
import { NewOrganizationDialog } from './new-organization-dialog';
import { OrganizationList } from './organization-list';
import { platformQuery } from './queries';

/** For platform admins: which organizations exist. Nothing from inside them. */
export function Organizations() {
  const [search, setSearch] = useState('');
  const organizations = useInfiniteQuery({
    ...platformQuery(search),
    placeholderData: keepPreviousData,
  });
  const { data, error, refetch } = organizations;
  const [creating, setCreating] = useState(false);
  const newButton = useRef<HTMLButtonElement>(null);

  // How the API answers everyone who is not a platform admin.
  if (error?.status === 404) return <PageMissing />;

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 max-w-prose">
          <PageTitle>Organizations</PageTitle>
          <p className="mt-1 text-soft">
            As a platform admin you can&apos;t see members, projects or findings inside an
            organization.
          </p>
        </div>
        {data && (
          <Button ref={newButton} onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" className="size-5" />
            New organization
          </Button>
        )}
      </header>

      <Handoff
        loading={<LoadingRows what="Loading organizations" />}
        failure={error}
        retry={refetch}
      >
        {data && (
          <OrganizationList
            organizations={data}
            query={organizations}
            search={search}
            onSearch={setSearch}
          />
        )}
      </Handoff>
      {creating && <NewOrganizationDialog opener={newButton} onClose={() => setCreating(false)} />}
    </div>
  );
}
