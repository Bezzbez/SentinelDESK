'use client';

import { chosenId, findings, type Assessment } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useAnnounce } from '@/components/announcer';
import { FormDialog } from '@/components/form-dialog';
import { LoadingDialog } from '@/components/loading-dialog';
import { Field, Select } from '@/components/ui/field';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { findingPath } from '@/lib/paths';
import { useApiForm } from '@/lib/use-api-form';
import { sd } from '@/lib/words';
import { usePeople } from '../people/use-people';
import { refreshWork } from '@/queries/work';
import { useOrganization } from '@/lib/organization';
import { FindingFields } from './finding-fields';
import { putFinding } from '@/queries/findings';

interface Props {
  /** The active ones the person takes part in. At least one. */
  assessments: Pick<Assessment, 'id' | 'name' | 'systems'>[];
  opener: FocusTarget;
  onClose: () => void;
}

export function NewFindingDialog(props: Props) {
  const { people, failure, retry } = usePeople();
  if (!people)
    return <LoadingDialog title="New finding" failure={failure} retry={retry} {...props} />;
  return <NewFindingForm people={people} {...props} />;
}

const schema = findings.create.body.extend({ assessmentId: chosenId('Choose an assessment.') });

function NewFindingForm({
  assessments,
  people,
  opener,
  onClose,
}: Props & { people: { id: string; name: string }[] }) {
  const { slug: org, membershipId } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const router = useRouter();
  const first = assessments[0]!;
  const { form, errors, problem, pending, submit } = useApiForm({
    schema,
    defaultValues: {
      assessmentId: first.id,
      systemId: first.systems[0]?.id ?? '',
      title: '',
      description: '',
      fix: '',
      severity: 'medium',
      ownerId: membershipId,
      dueOn: '',
      asvsRef: '',
    },
    send: ({ assessmentId, ...body }) =>
      call(findings.create, { params: { org, id: assessmentId }, body }),
    onDone: (created) => {
      putFinding(client, org, created);
      announce(`${sd(created.number)} is recorded.`);
      router.push(findingPath(org, created.number));
    },
    onFailure: () => void refreshWork(client, org),
  });
  const chosen = form.watch('assessmentId');
  const systems = assessments.find(({ id }) => id === chosen)?.systems ?? [];

  return (
    <FormDialog
      title="New finding"
      action="Record the finding"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      {assessments.length > 1 && (
        <Field label="Assessment" error={errors.assessmentId?.message}>
          {(control) => (
            <Select
              {...control}
              {...form.register('assessmentId', {
                // Every assessment has its own systems.
                onChange: (event: { target: { value: string } }) =>
                  form.setValue(
                    'systemId',
                    assessments.find(({ id }) => id === event.target.value)?.systems[0]?.id ?? '',
                  ),
              })}
            >
              {assessments.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <Field label="System" hint="Where the problem is." error={errors.systemId?.message}>
        {(control) => (
          // The key makes the choices and the chosen one change together.
          <Select key={chosen} {...control} {...form.register('systemId')}>
            {systems.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <FindingFields register={form.register} errors={errors} owners={people} />
    </FormDialog>
  );
}
