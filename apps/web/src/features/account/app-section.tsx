'use client';

import { me } from '@sentineldesk/contracts';
import { useRef, useState } from 'react';
import { useAnnounce } from '@/components/announcer';
import { FormDialog } from '@/components/form-dialog';
import { RecoveryCodes } from '@/components/recovery-codes';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { AppCodeField } from '../door/app-code-field';
import { DoorForm } from '../door/door-form';
import { ScanKey } from '../door/scan-key';
import { CurrentPasswordField } from './current-password-field';
import { Section } from './section';

interface Key {
  secret: string;
  uri: string;
}

/** Moves the account to another phone, without a time in which no app would work. */
export function AppSection({ email }: { email: string }) {
  const announce = useAnnounce();
  // Stays in place while its content changes, so focus can land here.
  const area = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  const [next, setNext] = useState<Key>();
  const [codes, setCodes] = useState<string[]>();

  return (
    <Section
      title="Authenticator app"
      about="Move it here when you get a new phone. The app you have now works until you finish."
    >
      <div ref={area} tabIndex={-1} className="grid gap-5 outline-none">
        {codes ? (
          <RecoveryCodes
            codes={codes}
            action="Done"
            onSaved={() => {
              setCodes(undefined);
              announce('Your new authenticator app is active.');
            }}
          />
        ) : next ? (
          <>
            <ScanKey {...next} />
            <ConfirmNext
              onDone={(saved) => {
                setNext(undefined);
                setCodes(saved);
              }}
              onStop={() => setNext(undefined)}
            />
          </>
        ) : (
          <Button look="quiet" className="justify-self-start" onClick={() => setAsking(true)}>
            Change the authenticator app
          </Button>
        )}
      </div>
      {asking && (
        <StartDialog
          email={email}
          opener={area}
          onClose={() => setAsking(false)}
          onStarted={setNext}
        />
      )}
    </Section>
  );
}

interface StartProps {
  email: string;
  opener: FocusTarget;
  onClose: () => void;
  onStarted: (key: Key) => void;
}

function StartDialog({ email, opener, onClose, onStarted }: StartProps) {
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: me.startAuthenticator.body,
    defaultValues: { password: '', code: '' },
    send: (body) => call(me.startAuthenticator, { body }),
    onDone: (key) => {
      onStarted(key);
      onClose();
    },
  });
  return (
    <FormDialog
      title="Change your authenticator app"
      action="Show the new key"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <CurrentPasswordField
        email={email}
        label="Your password"
        error={errors.password?.message}
        registration={form.register('password')}
      />
      <Field
        label="Code"
        hint="From the app you use now. If you no longer have it, enter a recovery code."
        error={errors.code?.message}
      >
        {(control) => (
          <Input
            {...control}
            {...form.register('code')}
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
          />
        )}
      </Field>
    </FormDialog>
  );
}

function ConfirmNext({
  onDone,
  onStop,
}: {
  onDone: (codes: string[]) => void;
  onStop: () => void;
}) {
  const { form, problem, pending, submit } = useApiForm({
    schema: me.confirmAuthenticator.body,
    defaultValues: { code: '' },
    send: (body) => call(me.confirmAuthenticator, { body }),
    onDone: ({ recoveryCodes }) => onDone(recoveryCodes),
  });
  return (
    <div className="grid gap-4">
      <h3 className="font-head text-xl font-semibold">2. Enter the code it shows</h3>
      <DoorForm onSubmit={submit} action="Use the new app" pending={pending} problem={problem}>
        <AppCodeField form={form} />
      </DoorForm>
      <Button look="plain" className="justify-self-start px-0" onClick={onStop}>
        Keep the app I have
      </Button>
    </div>
  );
}
