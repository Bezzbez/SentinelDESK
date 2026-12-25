'use client';

import { ProjectStatus, type Project, type ProjectStatus as Status } from '@sentineldesk/contracts';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { ComponentProps } from 'react';
import { Filter, Select } from '@/components/ui/field';
import { useAllPages } from '@/lib/use-all-pages';
import { projectStatusName } from '@/lib/words';
import { useOrganization } from '@/lib/organization';
import { projectsQuery } from '@/queries/work';

/** Filters a list by one project. The values are slugs, and empty means every project. */
export function ProjectSelect({ value, ...rest }: ComponentProps<'select'> & { value: string }) {
  const projects = useProjectsByStatus();
  const known = Object.values(projects).some((list) => list.some(({ slug }) => slug === value));
  return (
    <Filter name="Project">
      <Select aria-label="Project" value={value} {...rest}>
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
    </Filter>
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
