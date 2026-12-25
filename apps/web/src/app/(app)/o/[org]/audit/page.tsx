import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { AuditTrail } from '@/features/audit/audit-trail';

export const metadata: Metadata = { title: 'Audit trail' };

export default function Route() {
  return (
    <Page>
      <AuditTrail />
    </Page>
  );
}
