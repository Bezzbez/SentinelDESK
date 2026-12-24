'use client';

import { auth, NewPassword } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { Loading } from '@/components/loading';
import { NewPasswordField } from '@/components/new-password-field';
import { PageTitle } from '@/components/page-title';
import { call } from '@/lib/api';
import { useLinkToken } from '@/lib/link-token';
import { useApiForm } from '@/lib/use-api-form';
import { DoorForm } from './door-form';
import { DoorLink } from './door-link';

const schema = z.strictObject({ password: NewPassword });

export function ResetPassword() {
  const token = useLinkToken();
  if (token === undefined) return <Loading what="Checking your link" />;
  if (token === null)
    return (
      <div className="grid gap-4">
        <PageTitle takeFocus>You need a new link</PageTitle>
        <p className="text-soft">
          Choosing a new password starts with a link in your email. It works once, for 10 minutes.
          If you reloaded this page, open the link from the email again.
        </p>
        <DoorLink href="/forgot-password">Send a new link</DoorLink>
      </div>
    );
  return <ChoosePassword key={token} token={token} />;
}

function ChoosePassword({ token }: { token: string }) {
  const router = useRouter();
  const client = useQueryClient();
  const { form, errors, problem, pending, submit } = useApiForm({
    schema,
    defaultValues: { password: '' },
    send: ({ password }) => call(auth.confirmReset, { body: { token, password } }),
    onDone: () => {
      client.clear();
      router.replace('/sign-in?from=reset');
    },
    visitor: true,
  });
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <PageTitle>Choose a new password</PageTitle>
        <p className="text-soft">This also signs you out everywhere else.</p>
      </div>
      <DoorForm
        onSubmit={submit}
        action="Save the new password"
        pending={pending}
        problem={problem}
      >
        <NewPasswordField
          label="New password"
          error={errors.password?.message}
          registration={form.register('password')}
          autoFocus
        />
      </DoorForm>
      {problem && <DoorLink href="/forgot-password">Send a new link</DoorLink>}
    </div>
  );
}
