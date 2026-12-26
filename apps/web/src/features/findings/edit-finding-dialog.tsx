'use client';

import { findings, Severity, type FindingDetails } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useAnnounce } from '@/components/announcer';
import { ChangedMeanwhile } from '@/components/changed-meanwhile';
import { FormDialog } from '@/components/form-dialog';
import { LoadingDialog } from '@/components/loading-dialog';
import { Field, Textarea } from '@/components/ui/field';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { dayText } from '@/lib/days';
import { withFormer } from '@/lib/lists';
import { useApiForm } from '@/lib/use-api-form';
import { severityName } from '@/lib/words';
import { usePeople } from '@/queries/use-people';
import { FindingFields } from './finding-fields';
import { findingQuery, useFindingForm } from '@/queries/findings';

interface Props {
  finding: FindingDetails;
  opener: FocusTarget;
  onClose: () => void;
}

export function EditFindingDialog(props: Props) {
  const { people, failure, retry } = usePeople();
  if (!people)
    return <LoadingDialog title="Edit the finding" failure={failure} retry={retry} {...props} />;
  return <EditFindingForm people={people} {...props} />;
}

const valuesOf = (finding: FindingDetails) => ({
  title: finding.title,
  description: finding.description,
  fix: finding.fix,
  severity: finding.severity,
  ownerId: finding.owner.id,
  dueOn: finding.dueOn,
  asvsRef: finding.asvsRef,
  reason: undefined as string | undefined,
});

const schema = findings.update.body.omit({ version: true });
const rank = (severity: Severity) => Severity.options.indexOf(severity);

function EditFindingForm({
  finding,
  people,
  opener,
  onClose,
}: Props & { people: { id: string; name: string }[] }) {
  const announce = useAnnounce();
  const client = useQueryClient();
  const { params, put, ...shared } = useFindingForm(finding);
  const { form, errors, problem, theirs, pending, submit } = useApiForm({
    schema,
    defaultValues: valuesOf(finding),
    send: ({ reason, ...values }, version) =>
      call(findings.update, {
        params,
        body: { ...values, version, ...(reason && { reason }) },
      }),
    onDone: (saved) => {
      put(saved);
      announce('Finding saved.');
      onClose();
    },
    ...shared,
    newest: async () => {
      const now = await client.fetchQuery(findingQuery(params.org, params.number));
      return { values: valuesOf(now), version: now.version };
    },
  });
  const [severity, dueOn] = form.watch(['severity', 'dueOn']);
  // R10, as it is saved now: the newer one after someone else saved first.
  const saved = form.formState.defaultValues ?? {};
  const lowered = rank(severity ?? 'low') > rank(saved.severity ?? 'low');
  const extended = Boolean(dueOn && saved.dueOn && dueOn > saved.dueOn);
  const { relax, lower } = finding.may;

  return (
    <FormDialog
      title="Edit the finding"
      action="Save the finding"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <FindingFields
        register={form.register}
        errors={errors}
        owners={withFormer(people, [finding.owner])}
      />
      {(lowered || extended || errors.reason) &&
        ((!lowered || lower) && (!extended || relax) ? (
          <Field
            label="Reason"
            hint={`Needed to lower the severity or to move the due date back. It stays in the history.${lowered && saved.severity === 'critical' ? ' A second person still has to confirm the fix.' : ''}`}
            error={errors.reason?.message}
          >
            {(control) => (
              <Textarea
                {...control}
                {...form.register('reason', { setValueAs: (text?: string) => text || undefined })}
              />
            )}
          </Field>
        ) : (
          <p className="rounded-lg border border-field bg-navy px-3.5 py-3">
            {relax
              ? 'Only an admin can lower a finding from Critical.'
              : 'You owned this finding, so someone else has to lower its severity or move its due date back.'}
          </p>
        ))}
      <ChangedMeanwhile
        changes={[
          ['Title', theirs.title],
          ['Description', theirs.description],
          ['How to fix it', theirs.fix],
          ['Severity', theirs.severity && severityName[theirs.severity]],
          ['Due date', theirs.dueOn && dayText(theirs.dueOn)],
          ['Owner', theirs.ownerId && finding.owner.name],
          ['ASVS reference', theirs.asvsRef],
        ]}
      />
    </FormDialog>
  );
}
