import type { System } from '@sentineldesk/contracts';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { PickList } from '@/components/pick-list';
import { DateInput } from '@/components/ui/date-input';
import { Field, Input, Textarea } from '@/components/ui/field';

type Name = 'name' | 'scope' | 'authorizedBy' | 'authorizationNote' | 'startsOn' | 'endsOn';

interface Props {
  register: (name: Name) => UseFormRegisterReturn;
  errors: Partial<Record<Name | 'systemIds', { message?: string }>>;
  systems: Pick<System, 'id' | 'name'>[];
  systemIds: string[];
  onSystems: (ids: string[]) => void;
}

/** The fields that a new assessment and an edited one share. */
export function AssessmentFields({ register, errors, systems, systemIds, onSystems }: Props) {
  return (
    <>
      <Field label="Name" error={errors.name?.message}>
        {(control) => <Input {...control} {...register('name')} autoComplete="off" />}
      </Field>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label="Start date" error={errors.startsOn?.message}>
          {(control) => <DateInput {...control} {...register('startsOn')} />}
        </Field>
        <Field label="End date" error={errors.endsOn?.message}>
          {(control) => <DateInput {...control} {...register('endsOn')} />}
        </Field>
      </div>
      <Field
        label="Scope"
        hint="What may be tested and how, and what is off limits. Needed before it can start."
        error={errors.scope?.message}
      >
        {(control) => <Textarea {...control} {...register('scope')} />}
      </Field>
      <PickList
        legend="Systems"
        hint={errors.systemIds?.message ?? 'Only these can have findings.'}
        none="No systems yet. Add them on the Systems page, then choose them here."
        choices={systems}
        chosen={systemIds}
        onChange={onSystems}
      />
      <Field
        label="Authorized by"
        hint="The person who allowed this test. Needed before it can start."
        error={errors.authorizedBy?.message}
      >
        {(control) => <Input {...control} {...register('authorizedBy')} autoComplete="off" />}
      </Field>
      <Field
        label="About the authorization"
        hint="Such as the number of the signed document. Optional."
        error={errors.authorizationNote?.message}
      >
        {(control) => <Textarea {...control} {...register('authorizationNote')} />}
      </Field>
    </>
  );
}
