'use client';

import { assessments, type AssessmentDetails, type System } from '@sentineldesk/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useAnnounce } from '@/components/announcer';
import { ChangedMeanwhile } from '@/components/changed-meanwhile';
import { FormDialog } from '@/components/form-dialog';
import { LoadingDialog } from '@/components/loading-dialog';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { dayText } from '@/lib/days';
import { useApiForm } from '@/lib/use-api-form';
import { assessmentQuery, putAssessment, systemsQuery } from '../findings/queries';
import { refreshWork } from '../projects/queries';
import { useOrganization } from '../shell/organization';
import { AssessmentFields } from './assessment-fields';

interface Props {
  assessment: AssessmentDetails;
  opener: FocusTarget;
  onClose: () => void;
}

export function EditAssessmentDialog(props: Props) {
  const { slug: org } = useOrganization();
  const { data, error, refetch } = useQuery(systemsQuery(org));
  if (!data)
    return <LoadingDialog title="Edit the assessment" failure={error} retry={refetch} {...props} />;
  return <EditAssessmentForm systems={data.systems} {...props} />;
}

const valuesOf = (assessment: AssessmentDetails) => ({
  name: assessment.name,
  scope: assessment.scope,
  authorizedBy: assessment.authorizedBy,
  authorizationNote: assessment.authorizationNote,
  startsOn: assessment.startsOn,
  endsOn: assessment.endsOn,
  // Always in the same order, so that a difference means a change.
  systemIds: assessment.systems.map(({ id }) => id).sort(),
});

// Zod cannot leave a field out of an object that has a rule of its own, so the rule is repeated.
const { name, scope, authorizedBy, authorizationNote, startsOn, endsOn, systemIds } =
  assessments.update.body.shape;
const schema = z
  .strictObject({ name, scope, authorizedBy, authorizationNote, startsOn, endsOn, systemIds })
  .refine((dates) => !dates.startsOn || !dates.endsOn || dates.startsOn <= dates.endsOn, {
    path: ['endsOn'],
    message: 'The end date must not be before the start date.',
  });

function EditAssessmentForm({
  assessment,
  systems,
  opener,
  onClose,
}: Props & { systems: System[] }) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const { id } = assessment;
  const { form, errors, problem, theirs, pending, submit } = useApiForm({
    schema,
    defaultValues: valuesOf(assessment),
    version: assessment.version,
    send: (values, version) =>
      call(assessments.update, { params: { org, id }, body: { ...values, version } }),
    onDone: (saved) => {
      putAssessment(client, org, saved);
      announce('Assessment saved.');
      onClose();
    },
    onFailure: () => void refreshWork(client, org),
    newest: async () => {
      const now = await client.fetchQuery(assessmentQuery(org, id));
      return { values: valuesOf(now), version: now.version };
    },
  });
  const nameOf = (system: string) => systems.find((one) => one.id === system)?.name;

  return (
    <FormDialog
      title="Edit the assessment"
      action="Save the assessment"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <AssessmentFields
        register={form.register}
        errors={errors}
        systems={systems}
        systemIds={form.watch('systemIds') ?? []}
        onSystems={(ids) => form.setValue('systemIds', ids.toSorted(), { shouldDirty: true })}
      />
      <ChangedMeanwhile
        changes={[
          ['Name', theirs.name],
          ['Start date', theirs.startsOn && dayText(theirs.startsOn)],
          ['End date', theirs.endsOn && dayText(theirs.endsOn)],
          ['Scope', theirs.scope],
          ['Systems', theirs.systemIds?.map(nameOf).join(', ')],
          ['Authorized by', theirs.authorizedBy],
          ['About the authorization', theirs.authorizationNote],
        ]}
      />
    </FormDialog>
  );
}
