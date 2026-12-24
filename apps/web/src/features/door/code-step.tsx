'use client';

import { AppCode, auth, FactorCode, type Me } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { PageTitle } from '@/components/page-title';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { call } from '@/lib/api';
import { stagePath } from '@/lib/paths';
import { useApiForm } from '@/lib/use-api-form';
import { AppCodeField } from './app-code-field';
import { DoorForm } from './door-form';
import { StageGate } from './stage-gate';
import { StartOver } from './start-over';

const appSchema = z.strictObject({ code: AppCode });
const recoverySchema = z.strictObject({ code: FactorCode });

export function CodeStep() {
  return <StageGate stage="code">{(me) => <EnterCode me={me} />}</StageGate>;
}

function EnterCode({ me }: { me: Me }) {
  const [recovery, setRecovery] = useState(false);
  return (
    <div className="grid gap-6">
      {/* A new key starts an empty form and puts the cursor in it. */}
      <CodeForm key={String(recovery)} recovery={recovery} />
      <Button
        look="plain"
        onClick={() => setRecovery(!recovery)}
        className="justify-self-start px-0 text-blue"
      >
        {recovery ? 'Use your authenticator app instead' : 'Use a recovery code instead'}
      </Button>
      <StartOver email={me.user.email} />
    </div>
  );
}

function CodeForm({ recovery }: { recovery: boolean }) {
  const router = useRouter();
  const client = useQueryClient();
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: recovery ? recoverySchema : appSchema,
    defaultValues: { code: '' },
    send: (body) => call(auth.verifyCode, { body }),
    onDone: ({ stage }) => {
      client.clear();
      router.replace(stagePath[stage]);
    },
    onFailure: ({ status }) => {
      // Another tab got further: look again at which step is next.
      if (status === 409) return void client.resetQueries();
      form.resetField('code', { keepError: true });
      form.setFocus('code');
    },
  });

  return (
    <>
      <div className="grid gap-2">
        <PageTitle>{recovery ? 'Enter a recovery code' : 'Enter your code'}</PageTitle>
        <p className="text-soft">
          {recovery
            ? 'Use one of the codes you saved when you set up your account. Each code works once.'
            : 'Open your authenticator app and type the 6 digits it shows for SentinelDesk.'}
        </p>
      </div>
      <DoorForm onSubmit={submit} action="Finish signing in" pending={pending} problem={problem}>
        {recovery ? (
          <Field label="Recovery code" error={errors.code?.message}>
            {(control) => (
              <Input
                {...control}
                {...form.register('code')}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                autoFocus
              />
            )}
          </Field>
        ) : (
          <AppCodeField form={form} autoFocus />
        )}
      </DoorForm>
    </>
  );
}
