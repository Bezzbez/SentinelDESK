'use client';

import { AssessmentSort, AssessmentStatus } from '@sentineldesk/contracts';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { Empty } from '@/components/empty';
import { LoadMore } from '@/components/load-more';
import { Handoff } from '@/components/handoff';
import { LoadingRows } from '@/components/loading-rows';
import { AboveTable, SortSelect } from '@/components/sort-select';
import { Button } from '@/components/ui/button';
import { Filter, Select } from '@/components/ui/field';
import { Cell, Row, Table } from '@/components/ui/table';
import { dayText } from '@/lib/days';
import { assessmentPath } from '@/lib/paths';
import { sortedColumn, type Sorting } from '@/lib/sorting';
import { useAddress } from '@/lib/use-address';
import { assessmentStatusName, count } from '@/lib/words';
import { FindingsHeader } from '../findings/findings-header';
import { assessmentsQuery } from '@/queries/findings';
import { useOrganization } from '@/lib/organization';
import { NewAssessmentDialog } from './new-assessment-dialog';

const Sort = AssessmentSort.catch('-startsOn');
const sortWords: Record<AssessmentSort, string> = {
  '-startsOn': 'Latest start',
  startsOn: 'Earliest start',
  name: 'Name, A to Z',
  '-name': 'Name, Z to A',
};

export function Assessments() {
  const { slug: org, role } = useOrganization();
  const manages = role !== 'member';
  const [address, change] = useAddress();
  const status = AssessmentStatus.safeParse(address.get('status')).data;
  const sort = Sort.parse(address.get('sort'));
  const sorting: Sorting<AssessmentSort> = {
    sort,
    words: sortWords,
    onSort: (next) => change({ sort: next === '-startsOn' ? '' : next }),
  };
  const query = useInfiniteQuery({
    ...assessmentsQuery(org, { status, sort: sort === '-startsOn' ? undefined : sort }),
    placeholderData: keepPreviousData,
  });
  const [creating, setCreating] = useState(false);
  const newButton = useRef<HTMLButtonElement>(null);
  const found = query.data;

  return (
    <div className="grid grid-cols-1 gap-6">
      <FindingsHeader current="assessments">
        {manages && (
          <Button ref={newButton} onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" className="size-5" />
            New assessment
          </Button>
        )}
      </FindingsHeader>
      <Handoff
        loading={<LoadingRows what="Loading assessments" />}
        failure={query.error}
        retry={query.refetch}
      >
        {found && (
          <div className="grid grid-cols-1 gap-4">
            {(found.length > 0 || status) && (
              <AboveTable>
                <div className="flex flex-wrap items-end gap-3">
                  <Filter name="Status">
                    <Select
                      aria-label="Status"
                      value={status ?? ''}
                      onChange={(event) => change({ status: event.target.value })}
                    >
                      <option value="">Every status</option>
                      {AssessmentStatus.options.map((one) => (
                        <option key={one} value={one}>
                          {assessmentStatusName[one]}
                        </option>
                      ))}
                    </Select>
                  </Filter>
                  <SortSelect {...sorting} />
                </div>
              </AboveTable>
            )}
            {found.length ? (
              <>
                <Table
                  label="Assessments"
                  columns={[
                    sortedColumn('Assessment', 'name', sorting),
                    'Status',
                    sortedColumn('Dates', 'startsOn', sorting),
                    'Systems',
                    'Open findings',
                  ]}
                >
                  {found.map((one) => (
                    <Row key={one.id}>
                      <Cell className="py-1.5 columns:w-1/3">
                        <Link
                          href={assessmentPath(org, one.id)}
                          className="flex min-h-11 items-center font-medium wrap-anywhere transition-colors duration-fast hover:text-blue hover:underline"
                        >
                          {one.name}
                        </Link>
                      </Cell>
                      <Cell label="Status">{assessmentStatusName[one.status]}</Cell>
                      <Cell label="Dates">
                        {dayText(one.startsOn)} to {dayText(one.endsOn)}
                      </Cell>
                      <Cell label="Systems" className="wrap-anywhere">
                        {one.systems.length ? (
                          one.systems.map(({ name }) => name).join(', ')
                        ) : (
                          <span className="text-soft">None yet</span>
                        )}
                      </Cell>
                      <Cell label="Open findings" className="tabular-nums">
                        {one.findings.open} of {one.findings.total}
                      </Cell>
                    </Row>
                  ))}
                </Table>
                <LoadMore
                  query={query}
                  action="Show more assessments"
                  end={`All ${count(found.length, 'assessment')} are shown.`}
                />
              </>
            ) : (
              <Empty title={status ? 'No assessments with this status' : 'No assessments yet'}>
                {manages
                  ? 'An assessment says what may be tested, who allowed it and who takes part. You see those that you take part in, and admins see all of them.'
                  : 'An assessment appears here when a manager adds you to it.'}
              </Empty>
            )}
          </div>
        )}
      </Handoff>
      {creating && <NewAssessmentDialog opener={newButton} onClose={() => setCreating(false)} />}
    </div>
  );
}
