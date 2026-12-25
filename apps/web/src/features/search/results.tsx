import type { Found } from '@sentineldesk/contracts';
import type { ReactNode } from 'react';
import { SeverityName } from '@/components/severity';
import { roleName } from '@/lib/format';
import {
  assessmentPath,
  findingPath,
  peoplePath,
  projectPath,
  systemsPath,
  taskPath,
} from '@/lib/paths';
import {
  assessmentStatusName,
  environmentName,
  findingStatus,
  projectStatusName,
  sd,
  systemKindName,
  taskStatusName,
} from '@/lib/words';

export interface Result {
  /** Unique among all of them. */
  key: string;
  href: string;
  name: ReactNode;
  /** What it is like, in words. */
  facts: ReactNode;
}
export interface Group {
  name: string;
  results: Result[];
}

/** The groups that have something, in the order they are shown. */
export const groupsOf = (org: string, found: Found): Group[] =>
  [
    {
      name: 'Findings',
      results: found.findings.items.map((finding) => ({
        key: `finding-${finding.number}`,
        href: findingPath(org, finding.number),
        name: (
          <>
            <span className="text-soft tabular-nums">{sd(finding.number)}</span> {finding.title}
          </>
        ),
        facts: (
          <>
            <SeverityName severity={finding.severity} />
            <span className="sr-only">,</span> {findingStatus(finding)}
          </>
        ),
      })),
    },
    {
      name: 'Tasks',
      results: found.tasks.items.map(({ id, title, status, project }) => ({
        key: `task-${id}`,
        href: taskPath(org, id),
        name: title,
        facts: `${taskStatusName[status]}, ${project.name}`,
      })),
    },
    {
      name: 'Projects',
      results: found.projects.items.map(({ slug, name, status }) => ({
        key: `project-${slug}`,
        href: projectPath(org, slug),
        name,
        facts: projectStatusName[status],
      })),
    },
    {
      name: 'Assessments',
      results: found.assessments.items.map(({ id, name, status }) => ({
        key: `assessment-${id}`,
        href: assessmentPath(org, id),
        name,
        facts: assessmentStatusName[status],
      })),
    },
    {
      name: 'Systems',
      results: found.systems.items.map(({ id, name, kind, environment }) => ({
        key: `system-${id}`,
        href: systemsPath(org),
        name,
        facts: `${systemKindName[kind]}, ${environmentName[environment].toLowerCase()}`,
      })),
    },
    {
      name: 'People',
      results: found.people.items.map(({ id, name, role, status }) => ({
        key: `person-${id}`,
        // People have no page of their own, so this opens the list with only them in it.
        href: `${peoplePath(org)}?${new URLSearchParams({ search: name })}`,
        name,
        facts: roleName[role] + (status === 'suspended' ? ', suspended' : ''),
      })),
    },
  ].filter(({ results }) => results.length);

export const hasMore = (found: Found) => Object.values(found).some(({ more }) => more);
