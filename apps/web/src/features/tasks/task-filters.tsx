'use client';

import { Priority, TaskStatus } from '@sentineldesk/contracts';
import { Input, Select } from '@/components/ui/field';
import { useTyped } from '@/lib/use-typed';
import { priorityName, taskStatusName } from '@/lib/words';
import { PersonSelect } from '../people/person-select';
import { ProjectSelect } from '../projects/project-select';
import type { Filters } from './filters';

interface Props {
  filters: Filters;
  onChange: (changed: Partial<Filters>) => void;
}

export function TaskFilters({ filters, onChange }: Props) {
  return (
    <div role="search" aria-label="Tasks" className="flex flex-wrap items-center gap-3">
      <SearchBox search={filters.search} onSearch={(search) => onChange({ search })} />
      <PersonSelect
        aria-label="Owner"
        names={{ me: 'Mine', everyone: "Everyone's", someone: "One person's" }}
        value={filters.owner}
        onChange={(event) => onChange({ owner: event.target.value })}
      />
      <Select
        aria-label="Status"
        value={filters.status}
        onChange={(event) => onChange({ status: event.target.value as Filters['status'] })}
        className="w-auto max-sm:flex-[1_1_9rem]"
      >
        <option value="unfinished">Unfinished</option>
        <option value="any">Every status</option>
        {TaskStatus.options.map((status) => (
          <option key={status} value={status}>
            {taskStatusName[status]}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Priority"
        value={filters.priority}
        onChange={(event) => onChange({ priority: event.target.value as Filters['priority'] })}
        className="w-auto max-sm:flex-[1_1_9rem]"
      >
        <option value="any">Every priority</option>
        {Priority.options.map((priority) => (
          <option key={priority} value={priority}>
            {priorityName[priority]}
          </option>
        ))}
      </Select>
      <ProjectSelect
        value={filters.project}
        onChange={(event) => onChange({ project: event.target.value })}
      />
      <Select
        aria-label="End date"
        value={filters.late === 'true' ? 'late' : filters.dueSoon === 'true' ? 'soon' : 'any'}
        onChange={({ target: { value } }) =>
          onChange({
            late: value === 'late' ? 'true' : 'false',
            dueSoon: value === 'soon' ? 'true' : 'false',
          })
        }
        className="w-auto max-sm:flex-[1_1_9rem]"
      >
        <option value="any">Any end date</option>
        <option value="late">Late</option>
        <option value="soon">Ending soon</option>
      </Select>
    </div>
  );
}

function SearchBox({ search, onSearch }: { search: string; onSearch: (text: string) => void }) {
  const [text, setText] = useTyped(search, onSearch);
  return (
    <Input
      type="search"
      value={text}
      maxLength={120}
      onChange={(event) => setText(event.target.value)}
      placeholder="Search by title"
      aria-label="Search tasks by title"
      className="max-w-100 flex-[1_1_15rem] max-sm:max-w-none max-sm:basis-full"
    />
  );
}
