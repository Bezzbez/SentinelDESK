import type { UseFormRegisterReturn } from 'react-hook-form';
import { Field } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/password-input';

interface Props {
  email: string;
  label: string;
  error?: string;
  registration: UseFormRegisterReturn;
}

export function CurrentPasswordField({ email, label, error, registration }: Props) {
  return (
    <>
      {/* Tells password managers which account this is. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <Field label={label} error={error}>
        {(control) => (
          <PasswordInput {...control} {...registration} autoComplete="current-password" />
        )}
      </Field>
    </>
  );
}
