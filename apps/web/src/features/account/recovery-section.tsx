'use client';

import { me } from '@sentineldesk/contracts';
import { useRef, useState } from 'react';
import { useAnnounce } from '@/components/announcer';
import { FormDialog } from '@/components/form-dialog';
import { RecoveryCodes } from '@/components/recovery-codes';
import { Button } from '@/components/ui/button';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { CurrentPasswordField } from './current-password-field';
import { FreshCodeField } from './fresh-code-field';
import { Section } from '@/components/section';

export function RecoverySection({ email }: { email: string }) {
  const announce = useAnnounce();
  // Stays in place when the button makes room for the codes, so focus can land here.
  const area = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  const [codes, setCodes] = useState<string[]>();

  return (
    <Section
      title="Recovery codes"
      about="They let you in when you don't have your authenticator app. Make new ones if you lost them or used most of them."
    >
      <div ref={area} tabIndex={-1} className="outline-none">
        {codes ? (
          <RecoveryCodes
            codes={codes}
            action="Done"
            onSaved={() => {
              setCodes(undefined);
              announce('Your new recovery codes are active.');
            }}
          />
        ) : (
          <Button look="quiet" onClick={() => setAsking(true)}>
            Make new recovery codes
          </Button>
        )}
      </div>
      {asking && (
        <RenewDialog
          email={email}
          onDone={setCodes}
          onClose={() => setAsking(false)}
          opener={area}
        />
      )}
    </Section>
  );
}

interface DialogProps {
  email: string;
  onDone: (codes: string[]) => void;
  onClose: () => void;
  opener: FocusTarget;
}

function RenewDialog({ email, onDone, onClose, opener }: DialogProps) {
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: me.renewRecoveryCodes.body,
    defaultValues: { password: '', code: '' },
    send: (body) => call(me.renewRecoveryCodes, { body }),
    onDone: ({ recoveryCodes }) => {
      onDone(recoveryCodes);
      onClose();
    },
  });
  return (
    <FormDialog
      title="Make new recovery codes?"
      action="Make new codes"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <p className="text-soft">The codes you have now stop working.</p>
      <CurrentPasswordField
        email={email}
        label="Your password"
        error={errors.password?.message}
        registration={form.register('password')}
      />
      <FreshCodeField error={errors.code?.message} registration={form.register('code')} />
    </FormDialog>
  );
}
