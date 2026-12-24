import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm, type DefaultValues, type FieldValues, type Path } from 'react-hook-form';
import { z } from 'zod';
import type { ApiFailure } from './api';

interface Options<Values extends FieldValues, Checked extends FieldValues, Result> {
  schema: z.ZodType<Checked, Values>;
  defaultValues: DefaultValues<Values>;
  send: (values: Checked) => Promise<Result>;
  onDone: (result: Result, values: Checked) => void;
  onFailure?: (failure: ApiFailure) => void;
  /** Set on forms that work without a session. */
  visitor?: boolean;
}

/** For limits that have no message of their own in the contract. */
const words: z.core.$ZodErrorMap = (issue) => {
  if (issue.code === 'too_small') return `Use at least ${issue.minimum} characters.`;
  if (issue.code === 'too_big') return `Use at most ${issue.maximum} characters.`;
  return undefined;
};

/** A form checked by a contract. The API's field errors land on the matching fields. */
export function useApiForm<Values extends FieldValues, Checked extends FieldValues, Result>({
  schema,
  defaultValues,
  send,
  onDone,
  onFailure,
  visitor,
}: Options<Values, Checked, Result>) {
  const form = useForm<Values, unknown, Checked>({
    resolver: zodResolver(schema, { error: words }),
    defaultValues,
  });

  const mutation = useMutation({
    mutationFn: send,
    onSuccess: onDone,
    onError: (failure) => {
      const known = Object.entries(failure.fields).filter(([name]) => name in defaultValues);
      known.forEach(([name, message], index) =>
        form.setError(name as Path<Values>, { type: 'api', message }, { shouldFocus: index === 0 }),
      );
      if (!known.length) form.setError('root.api', { message: failure.message });
      onFailure?.(failure);
    },
    meta: { visitor },
  });

  return {
    form,
    errors: form.formState.errors,
    problem: form.formState.errors.root?.api?.message,
    pending: mutation.isPending,
    submit: form.handleSubmit((values) => {
      if (!mutation.isPending) mutation.mutate(values);
    }),
  };
}
