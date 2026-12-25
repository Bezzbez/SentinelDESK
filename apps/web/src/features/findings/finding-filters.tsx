'use client';

import { FindingStatus } from '@sentineldesk/contracts';
import { FilterFold } from '@/components/filter-fold';
import { AboveTable, SortSelect } from '@/components/sort-select';
import { Filter, Select } from '@/components/ui/field';
import { useTyped } from '@/lib/use-typed';
import { findingStatusName } from '@/lib/words';
import { PersonSelect } from '@/components/person-select';
import { ProjectSelect } from '@/components/project-select';
import { SearchInput } from '@/components/search-input';
import { sortWords, startFilters, type Filters } from './filters';

interface Props {
  filters: Filters;
  onChange: (changed: Partial<Filters>) => void;
}

/** The severity is chosen with the numbers above. */
export function FindingFilters({ filters, onChange }: Props) {
  const [text, setText] = useTyped(filters.search, (search) => onChange({ search }));
  const changed = (['owner', 'status', 'plan', 'project'] as const).filter(
    (name) => filters[name] !== startFilters[name],
  ).length;
  return (
    <AboveTable>
      <div role="search" aria-label="Findings" className="flex flex-wrap items-end gap-3">
        <SearchInput
          text={text}
          onText={setText}
          placeholder="Search by title or number"
          label="Search findings by title or number"
          className="flex-[1_1_15rem] max-sm:max-w-none max-sm:basis-full"
        />
        <FilterFold active={changed}>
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
        </FilterFold>
        <SortSelect sort={filters.sort} words={sortWords} onSort={(sort) => onChange({ sort })} />
      </div>
    </AboveTable>
  );
}
