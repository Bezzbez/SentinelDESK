import type { ReactNode } from 'react';
import { OrganizationGate } from '@/features/shell/organization';

export default function OrganizationLayout({ children }: { children: ReactNode }) {
  return <OrganizationGate>{children}</OrganizationGate>;
}
