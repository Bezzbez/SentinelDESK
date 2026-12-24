import type { UseFormRegisterReturn } from 'react-hook-form';
import { Field, Input } from './ui/field';

interface Props {
  label: string;
  hint: string;
  error?: string;
  registration: UseFormRegisterReturn;
}

/** The email of someone else, so the browser does not offer your own. */
export function OtherEmailField({ label, hint, error, registration }: Props) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => (
        <Input
          {...control}
          {...registration}
          type="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
      )}
    </Field>
  );
}
