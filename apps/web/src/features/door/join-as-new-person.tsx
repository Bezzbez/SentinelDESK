'use client';

import { auth, Name, NewPassword } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { NewPasswordField } from '@/components/new-password-field';
import { Field, Input } from '@/components/ui/field';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { DoorForm } from './door-form';
import type { InvitationLink, OpenedInvitation } from './invitation';

const schema = z.strictObject({ name: Name, password: NewPassword });

interface Props {
  link: InvitationLink;
  invitation: OpenedInvitation;
}

export function JoinAsNewPerson({ link, invitation }: Props) {
  const router = useRouter();
  const client = useQueryClient();
  const { form, errors, problem, pending, submit } = useApiForm({
    schema,
    defaultValues: { name: '', password: '' },
    send: (person) => call(auth.acceptInvitation, { body: { ...link, ...person } }),
    onDone: () => router.replace('/sign-in?from=joined'),
    // They made an account since this page opened: ask again, and the page offers to sign in.
    onFailure: ({ code }) => {
      if (code === 'SIGN_IN_TO_ACCEPT') void client.invalidateQueries({ queryKey: ['invitation'] });
    },
    visitor: true,
  });
  return (
    <DoorForm onSubmit={submit} action="Create your account" pending={pending} problem={problem}>
      <Field label="Your name" error={errors.name?.message}>
        {(control) => <Input {...control} {...form.register('name')} autoComplete="name" />}
      </Field>
      {/* Tells password managers which account the new password belongs to. */}
      <input type="email" autoComplete="username" value={invitation.email} readOnly hidden />
      <NewPasswordField
        label="Choose a password"
        error={errors.password?.message}
        registration={form.register('password')}
      />
    </DoorForm>
  );
}
