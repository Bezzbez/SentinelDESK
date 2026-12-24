'use client';

import { Password } from '@sentineldesk/contracts';
import type { ReactNode } from 'react';
import { z } from 'zod';
import { FormDialog } from '@/components/form-dialog';
import type { FocusTarget } from '@/components/ui/modal';
import { useApiForm } from '@/lib/use-api-form';
import { CurrentPasswordField } from './current-password-field';

const schema = z.strictObject({ password: Password });

interface Props<Result> {
  title: string;
  children: ReactNode;
  action: string;
  email: string;
  send: (password: string) => Promise<Result>;
  onDone: (result: Result) => void;
  onClose: () => void;
  opener: FocusTarget;
}

/** Asks for the password again before a sensitive change. */
export function PasswordDialog<Result>({
  title,
  children,
  action,
  email,
  send,
  onDone,
  onClose,
  opener,
}: Props<Result>) {
  const { form, errors, problem, pending, submit } = useApiForm({
    schema,
    defaultValues: { password: '' },
    send: ({ password }) => send(password),
    onDone: (result) => {
      onDone(result);
      onClose();
    },
  });
  return (
    <FormDialog
      title={title}
      action={action}
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <p className="text-soft">{children}</p>
      <CurrentPasswordField
        email={email}
        label="Your password"
        error={errors.password?.message}
        registration={form.register('password')}
      />
    </FormDialog>
  );
}
