'use client';

import { findings, whatIsMissing, type FindingDetails } from '@sentineldesk/contracts';
import { z } from 'zod';
import { useAnnounce } from '@/components/announcer';
import { Choice, Choices } from '@/components/choice';
import { FormDialog } from '@/components/form-dialog';
import { Field, Textarea } from '@/components/ui/field';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { useMe } from '@/lib/session';
import { useApiForm } from '@/lib/use-api-form';
import { sd } from '@/lib/words';
import { EvidenceLink } from './evidence';
import { FinishTask } from './finish-task';
import { useFindingForm } from '@/queries/findings';

interface Props {
  finding: FindingDetails;
  opener: FocusTarget;
  onClose: () => void;
}

const { notes } = findings.confirm.body.shape;
const schema = z
  .strictObject({
    decision: z.enum(['confirm', 'back'], 'Choose one of the two.'),
    notes,
    finishTask: z.boolean(),
  })
  .superRefine(({ decision, notes }, context) => {
    if (decision === 'back') whatIsMissing(notes, context, ['notes']);
  });

/** R11: the second person looks at what the first one tested, then closes it or sends it back. */
export function ConfirmFixDialog({ finding, opener, onClose }: Props) {
  const announce = useAnnounce();
  const name = useMe().data?.user.name;
  const { params, put, ...shared } = useFindingForm(finding);
  const [retest] = finding.retests;
  const { form, errors, problem, pending, submit } = useApiForm({
    schema,
    defaultValues: {
      // Nobody should confirm something that they did not choose.
      decision: undefined,
      notes: '',
      finishTask: finding.may.finishTask,
    },
    send: ({ decision, notes, finishTask }, version) => {
      const confirmed = decision === 'confirm';
      return call(findings.confirm, {
        params,
        body: { confirmed, notes, finishTask: finishTask && confirmed, version },
      });
    },
    onDone: (saved) => {
      put(saved);
      announce(
        saved.status === 'closed'
          ? `${sd(saved.number)} is confirmed and closed.`
          : `${sd(saved.number)} goes back to work.`,
      );
      onClose();
    },
    ...shared,
  });
  const decision = form.watch('decision');
  const confirms = decision === 'confirm';
  const sendsBack = decision === 'back';

  return (
    <FormDialog
      title={`Confirm the fix of ${sd(finding.number)}`}
      action={confirms ? 'Confirm and close' : sendsBack ? 'Send it back' : 'Record the decision'}
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      {retest && (
        <div className="grid gap-1 rounded-lg border border-line bg-navy px-4 py-3 leading-snug wrap-anywhere">
          <p className="font-medium">What {retest.tester.name} tested</p>
          <p className="whitespace-pre-line">{retest.notes}</p>
          {retest.evidenceUrl && (
            <p>
              <EvidenceLink url={retest.evidenceUrl} />
            </p>
          )}
        </div>
      )}
      <p className="text-soft wrap-anywhere">
        Recorded under your name{name && `, ${name}`}. It cannot be changed afterwards.
      </p>
      <Choices legend="Decision" error={errors.decision?.message}>
        <Choice
          title="Confirm"
          about="The evidence shows that the problem is gone. This closes the finding."
          value="confirm"
          {...form.register('decision')}
        />
        <Choice
          title="Send back"
          about="Something is missing. The finding goes back to “In progress”."
          value="back"
          {...form.register('decision')}
        />
      </Choices>
      <Field
        label={sendsBack ? 'What is missing?' : 'What did you check? (optional)'}
        hint={sendsBack ? 'So that the next retest can show it.' : undefined}
        error={errors.notes?.message}
      >
        {(control) => <Textarea {...control} {...form.register('notes')} />}
      </Field>
      {confirms && finding.may.finishTask && finding.task && (
        <FinishTask task={finding.task} {...form.register('finishTask')} />
      )}
    </FormDialog>
  );
}
