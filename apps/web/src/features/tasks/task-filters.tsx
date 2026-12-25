'use client';

import { Priority, TaskStatus } from '@sentineldesk/contracts';
import { FilterFold } from '@/components/filter-fold';
import { AboveTable, SortSelect } from '@/components/sort-select';
import { Filter, Select } from '@/components/ui/field';
import { useTyped } from '@/lib/use-typed';
import { priorityName, taskStatusName } from '@/lib/words';
import { PersonSelect } from '@/components/person-select';
import { ProjectSelect } from '@/components/project-select';
import { SearchInput } from '@/components/search-input';
import { sortWords, startFilters, type Filters } from './filters';

interface Props {
  filters: Filters;
  onChange: (changed: Partial<Filters>) => void;
}

export function TaskFilters({ filters, onChange }: Props) {
  const changed = (['owner', 'status', 'priority', 'project', 'late', 'dueSoon'] as const).filter(
    (name) => filters[name] !== startFilters[name],
  ).length;
  return (
    <AboveTable>
      <div role="search" aria-label="Tasks" className="flex flex-wrap items-end gap-3">
        <SearchBox search={filters.search} onSearch={(search) => onChange({ search })} />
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
              <option value="unfinished">Unfinished</option>
              <option value="any">Every status</option>
              {TaskStatus.options.map((status) => (
                <option key={status} value={status}>
                  {taskStatusName[status]}
                </option>
              ))}
            </Select>
          </Filter>
          <Filter name="Priority">
            <Select
              aria-label="Priority"
              value={filters.priority}
              onChange={(event) =>
                onChange({ priority: event.target.value as Filters['priority'] })
              }
            >
              <option value="any">Every priority</option>
              {Priority.options.map((priority) => (
                <option key={priority} value={priority}>
                  {priorityName[priority]}
                </option>
              ))}
            </Select>
          </Filter>
          <ProjectSelect
            value={filters.project}
            onChange={(event) => onChange({ project: event.target.value })}
          />
          <Filter name="End date">
            <Select
              aria-label="End date"
              value={filters.late === 'true' ? 'late' : filters.dueSoon === 'true' ? 'soon' : 'any'}
              onChange={({ target: { value } }) =>
                onChange({
                  late: value === 'late' ? 'true' : 'false',
                  dueSoon: value === 'soon' ? 'true' : 'false',
                })
              }
            >
              <option value="any">Any end date</option>
              <option value="late">Late</option>
              <option value="soon">Ending soon</option>
            </Select>
          </Filter>
        </FilterFold>
        <SortSelect sort={filters.sort} words={sortWords} onSort={(sort) => onChange({ sort })} />
      </div>
    </AboveTable>
  );
}

function SearchBox({ search, onSearch }: { search: string; onSearch: (text: string) => void }) {
  const [text, setText] = useTyped(search, onSearch);
  return (
    <SearchInput
      text={text}
      onText={setText}
      placeholder="Search by title"
      label="Search tasks by title"
      className="flex-[1_1_15rem] max-sm:max-w-none max-sm:basis-full"
    />
  );
}
