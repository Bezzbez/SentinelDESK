'use client';

import { me } from '@sentineldesk/contracts';
import { useRef, useState } from 'react';
import { FormDialog } from '@/components/form-dialog';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import type { FocusTarget } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { CurrentPasswordField } from './current-password-field';
import { FreshCodeField } from './fresh-code-field';
import { Section } from '@/components/section';

export function EmailSection({ email }: { email: string }) {
  const button = useRef<HTMLButtonElement>(null);
  const [asking, setAsking] = useState(false);
  const [sentTo, setSentTo] = useState<string>();
  return (
    <Section
      title="Email address"
      about="You sign in with it, and links for your account go there."
    >
      <p className="font-medium wrap-anywhere">{email}</p>
      {sentTo && (
        <Notice>
          We sent a link to {sentTo}. Open it in this browser within 10 minutes. If nothing arrives,
          check the address: it may already belong to an account.
        </Notice>
      )}
      <Button
        ref={button}
        look="quiet"
        className="justify-self-start"
        onClick={() => setAsking(true)}
      >
        Change the email address
      </Button>
      {asking && (
        <EmailDialog
          email={email}
          opener={button}
          onClose={() => setAsking(false)}
          onSent={setSentTo}
        />
      )}
    </Section>
  );
}

interface DialogProps {
  email: string;
  opener: FocusTarget;
  onClose: () => void;
  onSent: (email: string) => void;
}

function EmailDialog({ email, opener, onClose, onSent }: DialogProps) {
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: me.requestEmail.body,
    defaultValues: { email: '', password: '', code: '' },
    send: (body) => call(me.requestEmail, { body }),
    onDone: (_nothing, values) => {
      onSent(values.email);
      onClose();
    },
  });
  return (
    <FormDialog
      title="Change your email address"
      action="Send the link"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <p className="text-soft">
        We send a link to the new address. Nothing changes until you open it.
      </p>
      <Field label="New email address" error={errors.email?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('email')}
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
          />
        )}
      </Field>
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
