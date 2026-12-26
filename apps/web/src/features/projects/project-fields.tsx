import type { Person } from '@sentineldesk/contracts';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { DateInput } from '@/components/ui/date-input';
import { Field, Input, Select, Textarea } from '@/components/ui/field';

/** An empty date field means that there is no end date. */
const emptyToNull = (day: string) => day || null;

type Name = 'name' | 'summary' | 'leadId' | 'endsOn';

interface Props {
  register: (name: Name, options?: { setValueAs: typeof emptyToNull }) => UseFormRegisterReturn;
  errors: Partial<Record<Name, { message?: string }>>;
  leads: Pick<Person, 'id' | 'name'>[];
}

/** The fields that a new project and an edited one share. */
export function ProjectFields({ register, errors, leads }: Props) {
  return (
    <>
      <Field label="Name" error={errors.name?.message}>
        {(control) => <Input {...control} {...register('name')} autoComplete="off" />}
      </Field>
      <Field
        label="Summary"
        hint="One or two sentences about the goal. Optional."
        error={errors.summary?.message}
      >
        {(control) => <Textarea {...control} {...register('summary')} />}
      </Field>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field
          label="Lead"
          hint="Gets access to the project, if they have none yet."
          error={errors.leadId?.message}
        >
          {(control) => (
            <Select {...control} {...register('leadId')}>
              {leads.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="End date" hint="Optional." error={errors.endsOn?.message}>
          {(control) => (
            <DateInput {...control} {...register('endsOn', { setValueAs: emptyToNull })} />
          )}
        </Field>
      </div>
    </>
  );
}
