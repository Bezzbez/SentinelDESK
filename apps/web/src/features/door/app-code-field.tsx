import type { UseFormReturn } from 'react-hook-form';
import { Field, Input } from '@/components/ui/field';

interface Values {
  code: string;
}
interface Props {
  form: UseFormReturn<Values, unknown, Values>;
  autoFocus?: boolean;
}

/** Six digits. Apps show them as "123 456", so spaces that are typed or pasted are dropped. */
export function AppCodeField({ form, autoFocus }: Props) {
  return (
    <Field label="6-digit code" error={form.formState.errors.code?.message}>
      {(control) => (
        <Input
          {...control}
          {...form.register('code', {
            onChange: (event: { target: { value: string } }) =>
              form.setValue('code', event.target.value.replace(/\s/g, '')),
          })}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus={autoFocus}
          className="font-head text-xl tracking-[0.3em]"
        />
      )}
    </Field>
  );
}
