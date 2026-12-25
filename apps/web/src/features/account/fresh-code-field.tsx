import type { UseFormRegisterReturn } from 'react-hook-form';
import { Field, Input } from '@/components/ui/field';

/** Asks for a code again, before someone changes how they sign in. */
export function FreshCodeField({
  error,
  registration,
}: {
  error?: string;
  registration: UseFormRegisterReturn;
}) {
  return (
    <Field
      label="Code"
      hint="From your authenticator app. If you no longer have it, enter a recovery code."
      error={error}
    >
      {(control) => (
        <Input
          {...control}
          {...registration}
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
        />
      )}
    </Field>
  );
}
