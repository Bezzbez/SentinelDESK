'use client';

import { assessments, type Member, type System } from '@sentineldesk/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useAnnounce } from '@/components/announcer';
import { FormDialog } from '@/components/form-dialog';
import { LoadingDialog } from '@/components/loading-dialog';
import { PickList } from '@/components/pick-list';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { assessmentPath } from '@/lib/paths';
import { useApiForm } from '@/lib/use-api-form';
import { putAssessment, systemsQuery } from '@/queries/findings';
import { usePeople } from '@/queries/use-people';
import { useOrganization } from '@/lib/organization';
import { useTodayQuery } from '@/queries/organization';
import { AssessmentFields } from './assessment-fields';

interface Props {
  opener: FocusTarget;
  onClose: () => void;
}

export function NewAssessmentDialog(props: Props) {
  const { slug: org } = useOrganization();
  const { people, failure, retry } = usePeople();
  const systems = useQuery(systemsQuery(org));
  const { today, ...organization } = useTodayQuery();
  if (!people || !systems.data || !today)
    return (
      <LoadingDialog
        title="New assessment"
        failure={failure ?? systems.error ?? organization.error}
        retry={() => {
          retry();
          void systems.refetch();
          void organization.refetch();
        }}
        {...props}
      />
    );
  return (
    <NewAssessmentForm people={people} systems={systems.data.systems} today={today} {...props} />
  );
}

function NewAssessmentForm({
  people,
  systems,
  today,
  opener,
  onClose,
}: Props & { people: Member[]; systems: System[]; today: string }) {
  const { slug: org, membershipId: me } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const router = useRouter();
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: assessments.create.body,
    defaultValues: {
      name: '',
      scope: '',
      authorizedBy: '',
      authorizationNote: '',
      startsOn: today,
      endsOn: '',
      systemIds: [],
      participantIds: [],
    },
    send: (body) => call(assessments.create, { params: { org }, body }),
    onDone: (created) => {
      putAssessment(client, org, created);
      announce(`${created.name} is saved as a draft.`);
      router.push(assessmentPath(org, created.id));
    },
  });
  const [systemIds = [], participantIds = []] = form.watch(['systemIds', 'participantIds']);

  return (
    <FormDialog
      title="New assessment"
      action="Save the draft"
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
        systemIds={systemIds}
        onSystems={(ids) => form.setValue('systemIds', ids)}
      />
      <PickList
        legend="People who take part"
        hint="They see the assessment with all its findings and evidence, and can record both."
        none="Nobody else is here yet."
        choices={people.map(({ id, name }) => ({
          id,
          name,
          fixed: id === me ? 'You create it' : undefined,
        }))}
        chosen={[me, ...participantIds]}
        onChange={(ids) =>
          form.setValue(
            'participantIds',
            ids.filter((id) => id !== me),
          )
        }
      />
    </FormDialog>
  );
}
