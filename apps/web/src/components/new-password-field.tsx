import type { UseFormRegisterReturn } from 'react-hook-form';
import { Field } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/password-input';

interface Props {
  label: string;
  error?: string;
  registration: UseFormRegisterReturn;
  autoFocus?: boolean;
}

export function NewPasswordField({ label, error, registration, autoFocus }: Props) {
  return (
    <Field
      label={label}
      error={error}
      hint="At least 12 characters. A few unrelated words work well."
    >
      {(control) => (
        <PasswordInput
          {...control}
          {...registration}
          autoComplete="new-password"
          autoFocus={autoFocus}
        />
      )}
    </Field>
  );
}
