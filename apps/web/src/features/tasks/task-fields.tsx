import { Priority, type Person } from '@sentineldesk/contracts';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { DateInput } from '@/components/ui/date-input';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { priorityName } from '@/lib/words';

type Name = 'title' | 'description' | 'ownerId' | 'priority' | 'startsOn' | 'endsOn';

interface Props {
  register: (name: Name) => UseFormRegisterReturn;
  errors: Partial<Record<Name, { message?: string }>>;
  owners: Person[];
}

/** The fields that a new task and an edited one share. */
export function TaskFields({ register, errors, owners }: Props) {
  return (
    <>
      <Field label="Title" error={errors.title?.message}>
        {(control) => <Input {...control} {...register('title')} autoComplete="off" />}
      </Field>
      <Field label="Description" hint="Optional." error={errors.description?.message}>
        {(control) => <Textarea {...control} {...register('description')} />}
      </Field>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label="Owner" error={errors.ownerId?.message}>
          {(control) => (
            <Select {...control} {...register('ownerId')}>
              {owners.map(({ id, name, active }) => (
                <option key={id} value={id}>
                  {name}
                  {!active && ' (no longer has access)'}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Priority" error={errors.priority?.message}>
          {(control) => (
            <Select {...control} {...register('priority')}>
              {Priority.options.map((priority) => (
                <option key={priority} value={priority}>
                  {priorityName[priority]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Start date" error={errors.startsOn?.message}>
          {(control) => <DateInput {...control} {...register('startsOn')} />}
        </Field>
        <Field label="End date" error={errors.endsOn?.message}>
          {(control) => <DateInput {...control} {...register('endsOn')} />}
        </Field>
      </div>
    </>
  );
}
