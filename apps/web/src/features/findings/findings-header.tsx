import type { ReactNode } from 'react';
import { PageTitle } from '@/components/page-title';
import { Segments } from '@/components/segments';
import { assessmentsPath, findingsPath, mapPath, systemsPath } from '@/lib/paths';
import { useOrganization } from '../shell/organization';

type Page = 'findings' | 'map' | 'assessments' | 'systems';

const title: Record<Page, string> = {
  findings: 'Findings',
  map: 'Map of findings',
  assessments: 'Assessments',
  systems: 'Systems',
};
const about: Record<Page, string> = {
  findings: 'Security problems, and the work that fixes them',
  map: 'How projects, tasks, findings and systems belong together',
  assessments: 'Authorized security tests, with what they may touch',
  systems: 'What the assessments test',
};

/** The top of the pages about security testing. */
export function FindingsHeader({ current, children }: { current: Page; children?: ReactNode }) {
  const { slug, role } = useOrganization();
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <PageTitle>{title[current]}</PageTitle>
          <p className="mt-1 text-soft">{about[current]}</p>
        </div>
        {children}
      </header>
      <Segments
        label="Findings"
        current={current}
        items={[
          { value: 'findings', name: 'List', href: findingsPath(slug) },
          { value: 'map', name: 'Map', href: mapPath(slug) },
          { value: 'assessments', name: 'Assessments', href: assessmentsPath(slug) },
          // Only admins and managers decide what may be tested.
          ...(role === 'member'
            ? []
            : [{ value: 'systems' as const, name: 'Systems', href: systemsPath(slug) }]),
        ]}
      />
    </>
  );
}
