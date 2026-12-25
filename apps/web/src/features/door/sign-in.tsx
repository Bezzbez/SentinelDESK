'use client';

import { auth } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { PageTitle } from '@/components/page-title';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { PasswordInput } from '@/components/ui/password-input';
import { notedInvitation } from '@/lib/kept-invitation';
import { stagePath } from '@/lib/paths';
import { requestSignIn } from '@/lib/sign-in-request';
import { useApiForm } from '@/lib/use-api-form';
import { DoorForm } from './door-form';
import { DoorLink } from './door-link';

const notices = {
  ended: 'You were signed out. Sign in again to continue.',
  needed: 'Sign in to open that page.',
  'signed-out': 'You are signed out.',
  reset: 'Your password is changed. Sign in with the new one.',
  joined: 'Your account is ready. Sign in to add your authenticator app.',
  confirmed: 'Your email is confirmed. Sign in here to add your authenticator app.',
};
export type CameFrom = keyof typeof notices;

export function SignIn({ from }: { from?: CameFrom }) {
  const router = useRouter();
  const client = useQueryClient();
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: auth.signIn.body,
    defaultValues: { email: '', password: '' },
    send: requestSignIn,
    onDone: ({ stage }) => {
      // Nothing of whoever used this tab before may remain.
      client.clear();
      router.replace(stagePath[stage]);
    },
    onFailure: () => {
      form.resetField('password', { keepError: true });
    },
    visitor: true,
  });

  useEffect(() => {
    const invited = notedInvitation();
    if (invited) form.setValue('email', invited.email);
    form.setFocus(invited ? 'password' : 'email');
  }, [form]);

  return (
    <div className="grid gap-6">
      <PageTitle>Sign in to your workspace</PageTitle>
      {from && <Notice>{notices[from]}</Notice>}
      <DoorForm onSubmit={submit} action="Sign in" pending={pending} problem={problem}>
        <Field label="Email" error={errors.email?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('email')}
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
            />
          )}
        </Field>
        <Field label="Password" error={errors.password?.message}>
          {(control) => (
            <PasswordInput
              {...control}
              {...form.register('password')}
              autoComplete="current-password"
            />
          )}
        </Field>
      </DoorForm>
      <DoorLink href="/forgot-password">Forgot your password?</DoorLink>
    </div>
  );
}
