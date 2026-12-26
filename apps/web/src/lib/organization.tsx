'use client';

import type { Me } from '@sentineldesk/contracts';
import { useParams } from 'next/navigation';
import { createContext, useContext, type ReactNode } from 'react';
import { Loading } from '@/components/loading';
import { PageMissing } from '@/components/page-missing';
import { useMe } from './session';

export type MyOrganization = Me['organizations'][number];

const Current = createContext<MyOrganization | null>(null);

/** The organization in the address, with your role in it. The role only decides what to show. */
export function useOrganization(): MyOrganization {
  const organization = useContext(Current);
  if (!organization) throw new Error('useOrganization needs an OrganizationGate above it.');
  return organization;
}

export function OrganizationGate({ children }: { children: ReactNode }) {
  const { org } = useParams<{ org: string }>();
  const me = useMe();
  if (!me.data) return <Loading what="Loading" />;
  const organization = me.data.organizations.find(({ slug }) => slug === org);
  if (!organization) return <PageMissing />;
  // The key drops filters, open dialogs and typed text when the organization changes, or the person:
  // somebody else can sign in in another tab.
  return (
    <Current value={organization} key={organization.membershipId}>
      {children}
    </Current>
  );
}
