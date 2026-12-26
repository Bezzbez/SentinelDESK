import { Severity } from '@sentineldesk/contracts';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { DateInput } from '@/components/ui/date-input';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { severityName } from '@/lib/words';

type Name = 'title' | 'description' | 'fix' | 'severity' | 'ownerId' | 'dueOn' | 'asvsRef';

interface Props {
  register: (name: Name) => UseFormRegisterReturn;
  errors: Partial<Record<Name, { message?: string }>>;
  owners: { id: string; name: string; active?: boolean }[];
}

/** The fields that a new finding and an edited one share. */
export function FindingFields({ register, errors, owners }: Props) {
  return (
    <>
      <Field label="Title" error={errors.title?.message}>
        {(control) => <Input {...control} {...register('title')} autoComplete="off" />}
      </Field>
      <Field
        label="Description"
        hint="What is wrong, and how to see it. Optional."
        error={errors.description?.message}
      >
        {(control) => <Textarea {...control} {...register('description')} />}
      </Field>
      <Field label="How to fix it" hint="Optional." error={errors.fix?.message}>
        {(control) => <Textarea {...control} {...register('fix')} />}
      </Field>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label="Severity" error={errors.severity?.message}>
          {(control) => (
            <Select {...control} {...register('severity')}>
              {Severity.options.map((severity) => (
                <option key={severity} value={severity}>
                  {severityName[severity]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Due date" error={errors.dueOn?.message}>
          {(control) => <DateInput {...control} {...register('dueOn')} />}
        </Field>
        <Field label="Owner" hint="Fixes it, and cannot retest it." error={errors.ownerId?.message}>
          {(control) => (
            <Select {...control} {...register('ownerId')}>
              {owners.map(({ id, name, active = true }) => (
                <option key={id} value={id}>
                  {name}
                  {!active && ' (suspended)'}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          label="ASVS reference"
          hint="Such as V8 Authorization. Optional."
          error={errors.asvsRef?.message}
        >
          {(control) => <Input {...control} {...register('asvsRef')} autoComplete="off" />}
        </Field>
      </div>
    </>
  );
}
