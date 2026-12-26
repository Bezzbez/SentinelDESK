import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, type DefaultValues, type FieldValues, type Path } from 'react-hook-form';
import { z } from 'zod';
import type { ApiFailure } from './api';

interface Options<Values extends FieldValues, Checked extends FieldValues, Result> {
  schema: z.ZodType<Checked, Values>;
  defaultValues: DefaultValues<Values>;
  /** `version` is the one below, or a newer one after the person has seen what changed. */
  send: (values: Checked, version: number) => Promise<Result>;
  onDone: (result: Result, values: Checked) => void;
  onFailure?: (failure: ApiFailure) => void;
  /**
   * Of the record these values come from. The page behind the form may load a newer one at any time,
   * so the form keeps its own: old values sent with a new version would undo someone's work.
   */
  version?: number;
  /** Loads what is saved now, after someone else saved first. No values for forms that only add. */
  newest?: () => Promise<{ values?: Values; version: number }>;
  /** Set on forms that work without a session. */
  visitor?: boolean;
}

export const clash = 'CHANGED_MEANWHILE';
const clashWords =
  'Someone else saved changes first. What you typed is still here. Check it, then save again.';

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
  version: openedWith = 0,
  newest,
  visitor,
}: Options<Values, Checked, Result>) {
  const form = useForm<Values, unknown, Checked>({
    resolver: zodResolver(schema, { error: words }),
    defaultValues,
  });

  const [version, setVersion] = useState(openedWith);
  /** What someone else saved since this form was opened. */
  const [theirs, setTheirs] = useState<Partial<Values>>({});
  const takeNewest = async (load: NonNullable<typeof newest>) => {
    const before = form.formState.defaultValues as Partial<Values>;
    const { values: saved, version: now } = await load();
    setVersion(now);
    if (!saved) return;
    const changed = Object.entries(saved).filter(
      // As text, because lists are new objects each time.
      ([name, value]) => JSON.stringify(value) !== JSON.stringify(before[name]),
    );
    setTheirs((earlier) => ({ ...earlier, ...Object.fromEntries(changed) }));
    form.reset(saved, { keepDirtyValues: true, keepErrors: true });
  };

  const mutation = useMutation({
    mutationFn: (values: Checked) => send(values, version),
    onSuccess: (result, values) => {
      setTheirs({});
      // For forms that stay open.
      if (result && typeof result === 'object' && 'version' in result)
        setVersion(Number(result.version));
      onDone(result, values);
    },
    onError: async (failure) => {
      const known = Object.entries(failure.fields).filter(([name]) =>
        Object.hasOwn(defaultValues, name),
      );
      known.forEach(([name, message], index) =>
        form.setError(name as Path<Values>, { type: 'api', message }, { shouldFocus: index === 0 }),
      );
      if (failure.code === clash && newest) {
        // The form stays busy until the other change is on screen, so nobody saves without seeing it.
        // When this fails too, saving again is refused and asks once more.
        await takeNewest(newest).catch(() => undefined);
        form.setError('root.api', { message: clashWords });
      } else if (!known.length) form.setError('root.api', { message: failure.message });
      onFailure?.(failure);
    },
    meta: { visitor },
  });

  return {
    form,
    errors: form.formState.errors,
    problem: form.formState.errors.root?.api?.message,
    theirs,
    pending: mutation.isPending,
    failed: mutation.isError,
    submit: form.handleSubmit((values) => {
      if (!mutation.isPending) mutation.mutate(values);
    }),
  };
}
