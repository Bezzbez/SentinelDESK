'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useId, type ReactNode } from 'react';
import { LoadMore } from '@/components/load-more';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { count } from '@/lib/words';
import { useOrganization } from '@/lib/organization';
import { FindingTable } from './finding-table';
import { findingsQuery, type FindingQuery } from '@/queries/findings';

interface Props {
  filters: Pick<FindingQuery, 'task' | 'project' | 'assessment'>;
  title: string;
  /** Said when there are none. Null leaves the whole section out. */
  none: ReactNode;
}

/** The findings that belong to a task, a project or an assessment, on its own page. */
export function LinkedFindings({ filters, title, none }: Props) {
  const { slug: org } = useOrganization();
  const headingId = useId();
  const query = useInfiniteQuery(findingsQuery(org, filters));
  const { data: found } = query;
  if (none === null && !found?.length && !query.isError) return null;
  return (
    <section aria-labelledby={headingId} className="grid grid-cols-1 gap-4">
      <h2 id={headingId} className="text-xl">
        {title}
      </h2>
      {found ? (
        found.length ? (
          <>
            <FindingTable findings={found} label={title} withTask={!filters.task} />
            <LoadMore
              query={query}
              action="Show more findings"
              end={`All ${count(found.length, 'finding')} are shown.`}
            />
          </>
        ) : (
          <p className="text-soft">{none}</p>
        )
      ) : query.isError ? (
        <LoadProblem failure={query.error} retry={query.refetch} />
      ) : (
        <Loading what="Loading findings" className="py-6" />
      )}
    </section>
  );
}
