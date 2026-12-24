'use client';

import {
  Priority,
  ProjectStatus,
  TaskStatus,
  type Project,
  type ProjectStatus as Status,
} from '@sentineldesk/contracts';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Input, Select } from '@/components/ui/field';
import { useAllPages } from '@/lib/pages';
import { priorityName, projectStatusName, taskStatusName } from '@/lib/words';
import { membersQuery } from '../people/queries';
import { projectsQuery } from '../projects/queries';
import { useOrganization } from '../shell/organization';
import type { Filters } from './filters';

interface Props {
  filters: Filters;
  onChange: (changed: Partial<Filters>) => void;
}

export function TaskFilters({ filters, onChange }: Props) {
  const { slug: org, membershipId } = useOrganization();
  const members = useQuery(membersQuery(org)).data?.members ?? [];
  const others = members.filter(({ id }) => id !== membershipId);
  const projects = useProjectsByStatus();
  const known = Object.values(projects).some((list) =>
    list.some(({ slug }) => slug === filters.project),
  );

  return (
    <div role="search" aria-label="Tasks" className="flex flex-wrap items-center gap-3">
      <SearchBox search={filters.search} onSearch={(search) => onChange({ search })} />
      <Select
        aria-label="Owner"
        value={filters.owner}
        onChange={(event) => onChange({ owner: event.target.value })}
        className="w-auto max-w-44 max-sm:max-w-none max-sm:flex-[1_1_9rem]"
      >
        <option value="me">Mine</option>
        <option value="everyone">Everyone&apos;s</option>
        {!others.some(({ id }) => id === filters.owner) &&
          !['me', 'everyone'].includes(filters.owner) && (
            <option value={filters.owner}>One person&apos;s</option>
          )}
        {others.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </Select>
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
      <Select
        aria-label="Project"
        value={filters.project}
        onChange={(event) => onChange({ project: event.target.value })}
        className="w-auto max-w-44 max-sm:max-w-none max-sm:flex-[1_1_9rem]"
      >
        <option value="">Every project</option>
        {filters.project && !known && <option value={filters.project}>{filters.project}</option>}
        {ProjectStatus.options.map(
          (status) =>
            projects[status].length > 0 && (
              <optgroup key={status} label={projectStatusName[status]}>
                {projects[status].map(({ slug, name }) => (
                  <option key={slug} value={slug}>
                    {name}
                  </option>
                ))}
              </optgroup>
            ),
        )}
      </Select>
      <label className="flex min-h-11 items-center gap-2.5 pr-2 font-medium">
        <input
          type="checkbox"
          checked={filters.late === 'true'}
          onChange={(event) => onChange({ late: event.target.checked ? 'true' : 'false' })}
          className="size-5 shrink-0 accent-blue"
        />
        Late only
      </label>
    </div>
  );
}

function useProjectsByStatus(): Record<Status, Project[]> {
  const { slug } = useOrganization();
  const active = useInfiniteQuery(projectsQuery(slug, 'active'));
  const completed = useInfiniteQuery(projectsQuery(slug, 'completed'));
  const archived = useInfiniteQuery(projectsQuery(slug, 'archived'));
  useAllPages(active);
  useAllPages(completed);
  useAllPages(archived);
  return {
    active: active.data ?? [],
    completed: completed.data ?? [],
    archived: archived.data ?? [],
  };
}

/** Waits for a short pause in the typing before it searches. */
function SearchBox({ search, onSearch }: { search: string; onSearch: (text: string) => void }) {
  const [text, setText] = useState(search);
  // The address can also change without typing, such as when the filters are cleared.
  const [latest, setLatest] = useState(search);
  if (search !== latest) {
    setLatest(search);
    if (search !== text.trim()) setText(search);
  }

  const wanted = text.trim();
  useEffect(() => {
    if (wanted === search) return;
    const timer = setTimeout(() => onSearch(wanted), 300);
    return () => clearTimeout(timer);
  });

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
