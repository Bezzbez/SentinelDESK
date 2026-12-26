'use client';

import { ClosureKind, findings, longText, type FindingDetails } from '@sentineldesk/contracts';
import { z } from 'zod';
import { useAnnounce } from '@/components/announcer';
import { Choice, Choices } from '@/components/choice';
import { FormDialog } from '@/components/form-dialog';
import { DateInput } from '@/components/ui/date-input';
import { Field, Input, Textarea } from '@/components/ui/field';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { closureName, sd } from '@/lib/words';
import { useFindingForm } from '@/queries/findings';

interface Props {
  finding: FindingDetails;
  opener: FocusTarget;
  onClose: () => void;
}

const about: Record<ClosureKind, string> = {
  false_alarm: 'A closer look showed that this is not a problem.',
  duplicate: 'Another finding describes the same problem.',
  accepted_risk: 'The problem stays, and someone looks at the decision again on a set day.',
};

const Values = z.strictObject({
  kind: ClosureKind,
  duplicateOf: z.string(),
  reviewOn: z.string(),
  reason: longText(1_000),
});
/** The API's own check decides. This only picks the fields that belong to the kind. */
const bodyOf = ({ kind, reason, duplicateOf, reviewOn }: z.infer<typeof Values>, version = 1) =>
  findings.closeWithoutFix.body.safeParse({
    kind,
    reason,
    version,
    ...(kind === 'duplicate' && { duplicateOf: duplicateOf.replace(/^\s*sd-?/i, '') }),
    ...(kind === 'accepted_risk' && { reviewOn }),
  });
const schema = Values.superRefine((values, context) => {
  for (const { path, message } of bodyOf(values).error?.issues ?? [])
    context.addIssue({
      code: 'custom',
      path,
      message:
        path[0] === 'duplicateOf' ? 'Enter the number of a finding, such as SD-4821.' : message,
    });
});

/** docs/decisions.md, D37. */
export function CloseDialog({ finding, opener, onClose }: Props) {
  const announce = useAnnounce();
  const { params, put, ...shared } = useFindingForm(finding);
  const { form, errors, problem, pending, submit } = useApiForm({
    schema,
    defaultValues: {
      kind: 'false_alarm' as ClosureKind,
      duplicateOf: '',
      reviewOn: '',
      reason: '',
    },
    send: (values, version) =>
      call(findings.closeWithoutFix, { params, body: bodyOf(values, version).data! }),
    onDone: (saved) => {
      put(saved);
      announce(`${sd(saved.number)} is closed without a fix.`);
      onClose();
    },
    ...shared,
  });
  const kind = form.watch('kind');

  return (
    <FormDialog
      title={`Close ${sd(finding.number)} without a fix`}
      action="Close the finding"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <p className="text-soft">
        For a problem that was fixed, record a retest instead. This decision is kept under your
        name.
      </p>
      <Choices legend="Why?">
        {ClosureKind.options.map((option) => (
          <Choice
            key={option}
            title={closureName[option]}
            about={about[option]}
            value={option}
            {...form.register('kind')}
          />
        ))}
      </Choices>
      {kind === 'duplicate' && (
        <Field label="Number of the other finding" error={errors.duplicateOf?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('duplicateOf')}
              autoComplete="off"
              placeholder="SD-4821"
            />
          )}
        </Field>
      )}
      {kind === 'accepted_risk' && (
        <Field
          label="Look at it again on"
          hint="Within a year. From that day it appears under “Needs attention today”."
          error={errors.reviewOn?.message}
        >
          {(control) => <DateInput {...control} {...form.register('reviewOn')} />}
        </Field>
      )}
      <Field label="Reason" error={errors.reason?.message}>
        {(control) => <Textarea {...control} {...form.register('reason')} />}
      </Field>
    </FormDialog>
  );
}
