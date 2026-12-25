'use client';

import { ProjectStatus, type Project, type ProjectStatus as Status } from '@sentineldesk/contracts';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { ComponentProps } from 'react';
import { Select } from '@/components/ui/field';
import { useAllPages } from '@/lib/pages';
import { projectStatusName } from '@/lib/words';
import { useOrganization } from '../shell/organization';
import { projectsQuery } from './queries';

/** Filters a list by one project. The values are slugs, and empty means every project. */
export function ProjectSelect({ value, ...rest }: ComponentProps<'select'> & { value: string }) {
  const projects = useProjectsByStatus();
  const known = Object.values(projects).some((list) => list.some(({ slug }) => slug === value));
  return (
    <Select
      aria-label="Project"
      value={value}
      className="w-auto max-w-44 max-sm:max-w-none max-sm:flex-[1_1_9rem]"
      {...rest}
    >
      <option value="">Every project</option>
      {value && !known && <option value={value}>{value}</option>}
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
