'use client';

import { findings as findingsApi } from '@sentineldesk/contracts';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { Download } from '@/components/download';
import { Empty } from '@/components/empty';
import { LoadMore } from '@/components/load-more';
import { Handoff } from '@/components/handoff';
import { LoadingRows } from '@/components/loading-rows';
import { NoMatch } from '@/components/no-match';
import { Button } from '@/components/ui/button';
import { download } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useKeepList } from '@/lib/list-address';
import { findingsPath } from '@/lib/paths';
import { count } from '@/lib/words';
import { useOrganization } from '@/lib/organization';
import { readFilters, sortWords, startFilters, toAddress, toQuery, type Filters } from './filters';
import { FindingFilters } from './finding-filters';
import { FindingTable } from './finding-table';
import { FindingsHeader } from './findings-header';
import { NewFindingDialog } from './new-finding-dialog';
import { assessmentsQuery, findingsQuery } from '@/queries/findings';
import { SeverityNumbers } from './severity-numbers';

/** Every finding the person can see. The filters live in the address, so a view can be shared. */
export function Findings() {
  const { slug: org } = useOrganization();
  const filters = readFilters(useSearchParams());
  const query = toQuery(filters);
  const findings = useInfiniteQuery({
    ...findingsQuery(org, query),
    placeholderData: keepPreviousData,
  });
  const found = findings.data;
  // Findings are recorded inside an assessment that is going on.
  const active = useInfiniteQuery(assessmentsQuery(org, { status: 'active' }));
  const [adding, setAdding] = useState(false);
  const newButton = useRef<HTMLButtonElement>(null);

  const show = (next: Filters) =>
    window.history.replaceState(null, '', window.location.pathname + toAddress(next));
  useKeepList(findingsPath(org), toAddress(filters));
  const change = (changed: Partial<Filters>) => show({ ...filters, ...changed });

  return (
    <div className="grid grid-cols-1 gap-6">
      <FindingsHeader current="findings">
        {Boolean(active.data?.length) && (
          <Button ref={newButton} onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" className="size-5" />
            New finding
          </Button>
        )}
      </FindingsHeader>
      <SeverityNumbers chosen={filters.severity} onChoose={(severity) => change({ severity })} />
      <div className="grid grid-cols-1 gap-4">
        <FindingFilters filters={filters} onChange={change} />
        <Download
          query={query}
          what="finding"
          hidden={!found?.length}
          get={(shown, on) => download(findingsApi.export, { params: { org }, query: shown }, on)}
        >
          <p role="status" className="text-sm text-soft">
            {findings.isPlaceholderData
              ? 'Loading findings'
              : found && (findings.hasNextPage ? 'First ' : '') + count(found.length, 'finding')}
          </p>
        </Download>
        <Handoff
          loading={<LoadingRows what="Loading findings" />}
          failure={findings.error}
          retry={findings.refetch}
        >
          {found && (
            <div
              className={cn(
                'animate-rise grid gap-4 transition-opacity duration-fast',
                findings.isPlaceholderData && 'opacity-60',
              )}
            >
              {found.length ? (
                <>
                  <FindingTable
                    findings={found}
                    sorting={{
                      sort: filters.sort,
                      words: sortWords,
                      onSort: (sort) => change({ sort }),
                    }}
                  />
                  <LoadMore
                    query={findings}
                    action="Show more findings"
                    end={`All ${count(found.length, 'finding')} are shown.`}
                  />
                </>
              ) : toAddress({ ...filters, sort: startFilters.sort }) ? (
                <NoMatch
                  title="No matching findings"
                  advice="Try another title or fewer filters."
                  action="Show everything that is not closed"
                  onClear={() => show({ ...startFilters, sort: filters.sort })}
                />
              ) : (
                <Empty title="No open findings">
                  Problems that an assessment finds appear here until they are closed. You see those
                  of your assessments and projects, and the ones you own.
                </Empty>
              )}
            </div>
          )}
        </Handoff>
      </div>
      {adding && active.data && (
        <NewFindingDialog
          assessments={active.data}
          opener={newButton}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  );
}
