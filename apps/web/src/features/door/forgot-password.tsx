'use client';

import { auth } from '@sentineldesk/contracts';
import { useState } from 'react';
import { PageTitle } from '@/components/page-title';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { DoorForm } from './door-form';
import { DoorLink } from './door-link';

export function ForgotPassword() {
  const [sentTo, setSentTo] = useState<string>();
  return (
    <div className="grid gap-6">
      {sentTo ? (
        <Sent email={sentTo} onAgain={() => setSentTo(undefined)} />
      ) : (
        <AskForLink onSent={setSentTo} />
      )}
      <DoorLink href="/sign-in">Back to sign in</DoorLink>
    </div>
  );
}

/** The same words for every address, so this page never tells who has an account. */
function Sent({ email, onAgain }: { email: string; onAgain: () => void }) {
  return (
    <div className="grid gap-4">
      <PageTitle takeFocus>Check your email</PageTitle>
      <p className="text-soft">
        If <b className="font-medium wrap-anywhere text-ink">{email}</b> has an account, a link to
        choose a new password is on its way. It works once, for 10 minutes.
      </p>
      <p className="text-soft">Nothing there? Look in your spam folder, or check the address.</p>
      <Button look="quiet" onClick={onAgain} className="justify-self-start">
        Try another address
      </Button>
    </div>
  );
}

function AskForLink({ onSent }: { onSent: (email: string) => void }) {
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: auth.requestReset.body,
    defaultValues: { email: '' },
    send: (body) => call(auth.requestReset, { body }),
    onDone: (_result, { email }) => onSent(email),
    visitor: true,
  });
  return (
    <>
      <div className="grid gap-2">
        <PageTitle>Forgot your password?</PageTitle>
        <p className="text-soft">
          Enter your email and we will send you a link to choose a new one.
        </p>
      </div>
      <DoorForm onSubmit={submit} action="Send the link" pending={pending} problem={problem}>
        <Field label="Email" error={errors.email?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('email')}
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
            />
          )}
        </Field>
      </DoorForm>
    </>
  );
}
