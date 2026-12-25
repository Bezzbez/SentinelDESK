import type { ReactNode } from 'react';
import { PageTitle } from '@/components/page-title';
import { Segments } from '@/components/segments';
import { peoplePath, teamsPath } from '@/lib/paths';
import { useOrganization } from '../shell/organization';

interface Props {
  current: 'members' | 'teams';
  /** The main button of the page, for those who may use it. */
  children?: ReactNode;
}

/** The top of both pages about people. */
export function PeopleHeader({ current, children }: Props) {
  const { slug, name } = useOrganization();
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <PageTitle>{current === 'members' ? 'People' : 'Teams'}</PageTitle>
          <p className="mt-1 wrap-anywhere text-soft">
            {current === 'members' ? 'Members' : 'Teams'} of {name}
          </p>
        </div>
        {children}
      </header>
      <Segments
        label="People"
        current={current}
        items={[
          { value: 'members', name: 'Members', href: peoplePath(slug) },
          { value: 'teams', name: 'Teams', href: teamsPath(slug) },
        ]}
      />
    </>
  );
}
