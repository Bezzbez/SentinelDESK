'use client';

import { me } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useAnnounce } from '@/components/announcer';
import { NewPasswordField } from '@/components/new-password-field';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { CurrentPasswordField } from './current-password-field';
import { sessionsQuery } from './queries';
import { Section } from '@/components/section';

export function PasswordSection({ email }: { email: string }) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: me.changePassword.body,
    defaultValues: { currentPassword: '', newPassword: '' },
    send: (body) => call(me.changePassword, { body }),
    onDone: () => {
      form.reset();
      void client.invalidateQueries(sessionsQuery);
      announce('Password changed. Your other sessions are ended.');
    },
  });
  return (
    <Section title="Password" about="Changing it signs you out on your other devices.">
      <form method="post" noValidate onSubmit={submit} className="grid max-w-md grid-cols-1 gap-4">
        <CurrentPasswordField
          email={email}
          label="Current password"
          error={errors.currentPassword?.message}
          registration={form.register('currentPassword')}
        />
        <NewPasswordField
          label="New password"
          error={errors.newPassword?.message}
          registration={form.register('newPassword')}
        />
        <Problem>{problem}</Problem>
        <Button type="submit" busy={pending} className="justify-self-start">
          Change the password
        </Button>
      </form>
    </Section>
  );
}
