'use client';

import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { useMe } from '@/lib/session';
import { AppSection } from './app-section';
import { ColorsSection } from './colors-section';
import { EmailSection } from './email-section';
import { NameSection } from './name-section';
import { PasswordSection } from './password-section';
import { RecoverySection } from './recovery-section';
import { SessionsSection } from './sessions-section';

export function Account() {
  const me = useMe();
  if (!me.data) return <Loading what="Loading your account" />;
  const { user } = me.data;
  return (
    <div className="grid max-w-3xl grid-cols-1 gap-6">
      <div>
        <PageTitle>Your account</PageTitle>
        <p className="mt-1 text-soft wrap-anywhere">{user.email}</p>
      </div>
      <NameSection name={user.name} />
      <ColorsSection />
      <EmailSection email={user.email} />
      <PasswordSection email={user.email} />
      <AppSection email={user.email} />
      <RecoverySection email={user.email} />
      <SessionsSection email={user.email} />
    </div>
  );
}
