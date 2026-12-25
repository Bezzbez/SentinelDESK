'use client';

import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { Empty } from '@/components/empty';
import { LoadMore } from '@/components/load-more';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { NoMatch } from '@/components/no-match';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { count } from '@/lib/words';
import { useOrganization } from '../shell/organization';
import { readFilters, startFilters, toAddress, toQuery, type Filters } from './filters';
import { FindingFilters } from './finding-filters';
import { FindingTable } from './finding-table';
import { FindingsHeader } from './findings-header';
import { NewFindingDialog } from './new-finding-dialog';
import { assessmentsQuery, findingsQuery } from './queries';
import { SeverityNumbers } from './severity-numbers';

/** Every finding the person can see. The filters live in the address, so a view can be shared. */
export function Findings() {
  const { slug: org } = useOrganization();
  const filters = readFilters(useSearchParams());
  const findings = useInfiniteQuery({
    ...findingsQuery(org, toQuery(filters)),
    placeholderData: keepPreviousData,
  });
  const found = findings.data;
  // Findings are recorded inside an assessment that is going on.
  const active = useInfiniteQuery(assessmentsQuery(org, { status: 'active' }));
  const [adding, setAdding] = useState(false);
  const newButton = useRef<HTMLButtonElement>(null);

  const show = (next: Filters) =>
    window.history.replaceState(null, '', window.location.pathname + toAddress(next));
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
        <p role="status" className="text-sm text-soft">
          {findings.isPlaceholderData
            ? 'Loading findings'
            : found && (findings.hasNextPage ? 'First ' : '') + count(found.length, 'finding')}
        </p>
        {found ? (
          <div
            className={cn(
              'animate-rise grid gap-4 transition-opacity duration-150',
              findings.isPlaceholderData && 'opacity-60',
            )}
          >
            {found.length ? (
              <>
                <FindingTable findings={found} />
                <LoadMore
                  query={findings}
                  action="Show more findings"
                  end={`All ${count(found.length, 'finding')} are shown.`}
                />
              </>
            ) : toAddress(filters) ? (
              <NoMatch
                title="No matching findings"
                advice="Try another title or fewer filters."
                action="Show everything that is not closed"
                onClear={() => show(startFilters)}
              />
            ) : (
              <Empty title="No open findings">
                Problems that an assessment finds appear here until they are closed. You see those
                of your assessments and projects, and the ones you own.
              </Empty>
            )}
          </div>
        ) : findings.isError ? (
          <LoadProblem failure={findings.error} retry={findings.refetch} />
        ) : (
          <Loading what="Loading findings" />
        )}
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
