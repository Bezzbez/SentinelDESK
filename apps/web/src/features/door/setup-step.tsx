'use client';

import { auth } from '@sentineldesk/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { RecoveryCodes } from '@/components/recovery-codes';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { AppCodeField } from './app-code-field';
import { AskForSetupLink } from './ask-for-setup-link';
import { DoorForm } from './door-form';
import { ScanKey } from './scan-key';
import { StageGate } from './stage-gate';
import { StartOver } from './start-over';

export function SetupStep() {
  const router = useRouter();
  const client = useQueryClient();
  const [codes, setCodes] = useState<string[]>();

  // Outside the gate: the session is complete now, and the gate would move on before they are saved.
  if (codes)
    return (
      <div className="grid gap-6">
        <PageTitle takeFocus>Save your recovery codes</PageTitle>
        <RecoveryCodes
          codes={codes}
          action="Open your workspace"
          onSaved={() => {
            client.clear();
            router.replace('/');
          }}
        />
      </div>
    );
  return (
    <StageGate stage="setup">
      {(me) => (
        <div className="grid gap-6">
          <AddApp email={me.user.email} onDone={setCodes} />
          <StartOver email={me.user.email} />
        </div>
      )}
    </StageGate>
  );
}

interface AddAppProps {
  email: string;
  onDone: (codes: string[]) => void;
}

function AddApp({ email, onDone }: AddAppProps) {
  const client = useQueryClient();
  // Asked for once: a second secret would make the scanned code useless. Not kept afterwards.
  const setup = useQuery({
    queryKey: ['authenticator-setup'],
    queryFn: () => call(auth.startSetup),
    staleTime: Infinity,
    gcTime: 0,
    // After a refusal too: the tab that opened the link may be showing its code by now.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  // A refusal means another tab got further, so everything is asked again.
  const startAgain = () => void client.resetQueries();

  if (setup.isPending) return <Loading what="Preparing your code" />;
  if (setup.error?.code === 'CONFIRM_EMAIL_FIRST') return <AskForSetupLink email={email} />;
  if (setup.isError) return <LoadProblem failure={setup.error} retry={startAgain} />;
  const { secret, uri } = setup.data;

  return (
    <>
      <div className="grid gap-2">
        <PageTitle takeFocus>Add an authenticator app</PageTitle>
        <p className="text-soft">
          Everyone here signs in with a password and a code from an app, such as Google
          Authenticator, Microsoft Authenticator or 1Password.
        </p>
      </div>
      <ScanKey secret={secret} uri={uri} />
      <div className="grid gap-4">
        <h2 className="text-xl">2. Enter the code it shows</h2>
        <ConfirmApp onDone={onDone} />
      </div>
    </>
  );
}

function ConfirmApp({ onDone }: { onDone: (codes: string[]) => void }) {
  const client = useQueryClient();
  const { form, problem, pending, submit } = useApiForm({
    schema: auth.confirmSetup.body,
    defaultValues: { code: '' },
    send: (body) => call(auth.confirmSetup, { body }),
    onDone: ({ recoveryCodes }) => onDone(recoveryCodes),
    onFailure: ({ status }) => {
      if (status === 409) return void client.resetQueries();
      form.resetField('code', { keepError: true });
      form.setFocus('code');
    },
  });
  return (
    <DoorForm onSubmit={submit} action="Confirm the app" pending={pending} problem={problem}>
      <AppCodeField form={form} />
    </DoorForm>
  );
}
