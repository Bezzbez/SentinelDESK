'use client';

import { FindingStatus } from '@sentineldesk/contracts';
import { AboveTable, SortSelect } from '@/components/sort-select';
import { Filter, Input, Select } from '@/components/ui/field';
import { useTyped } from '@/lib/use-typed';
import { findingStatusName } from '@/lib/words';
import { PersonSelect } from '../people/person-select';
import { ProjectSelect } from '../projects/project-select';
import { sortWords, type Filters } from './filters';

interface Props {
  filters: Filters;
  onChange: (changed: Partial<Filters>) => void;
}

/** The severity is chosen with the numbers above. */
export function FindingFilters({ filters, onChange }: Props) {
  const [text, setText] = useTyped(filters.search, (search) => onChange({ search }));
  return (
    <AboveTable>
      <div role="search" aria-label="Findings" className="flex flex-wrap items-end gap-3">
        <Input
          type="search"
          value={text}
          maxLength={120}
          onChange={(event) => setText(event.target.value)}
          placeholder="Search by title or number"
          aria-label="Search findings by title or number"
          className="max-w-100 flex-[1_1_15rem] max-sm:max-w-none max-sm:basis-full"
        />
        <PersonSelect
          name="Owner"
          names={{ me: 'Mine', everyone: "Everyone's", someone: "One person's" }}
          value={filters.owner}
          onChange={(event) => onChange({ owner: event.target.value })}
        />
        <Filter name="Status">
          <Select
            aria-label="Status"
            value={filters.status}
            onChange={(event) => onChange({ status: event.target.value as Filters['status'] })}
          >
            <option value="unfinished">Not closed</option>
            <option value="any">Every status</option>
            {FindingStatus.options.map((status) => (
              <option key={status} value={status}>
                {findingStatusName[status]}
              </option>
            ))}
          </Select>
        </Filter>
        <Filter name="Plan">
          <Select
            aria-label="Plan"
            value={filters.plan}
            onChange={(event) => onChange({ plan: event.target.value as Filters['plan'] })}
          >
            <option value="any">Planned or not</option>
            <option value="none">No task yet</option>
            <option value="conflict">Due before the task ends</option>
          </Select>
        </Filter>
        <ProjectSelect
          value={filters.project}
          onChange={(event) => onChange({ project: event.target.value })}
        />
        <SortSelect sort={filters.sort} words={sortWords} onSort={(sort) => onChange({ sort })} />
      </div>
    </AboveTable>
  );
}
