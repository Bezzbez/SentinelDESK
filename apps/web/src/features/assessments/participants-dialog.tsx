'use client';

import { assessments, type AssessmentDetails, type Member } from '@sentineldesk/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAnnounce } from '@/components/announcer';
import { Flag } from '@/components/flag';
import { FormDialog } from '@/components/form-dialog';
import { LoadingDialog } from '@/components/loading-dialog';
import { PickList } from '@/components/pick-list';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { difference, withFormer } from '@/lib/lists';
import { assessmentsPath } from '@/lib/paths';
import { putAssessment } from '../findings/queries';
import { usePeople } from '../people/use-people';
import { forgetWork, refreshWork } from '../projects/queries';
import { useOrganization } from '../shell/organization';

interface Props {
  assessment: AssessmentDetails;
  opener: FocusTarget;
  onClose: () => void;
}

export function ParticipantsDialog(props: Props) {
  const { people, failure, retry } = usePeople();
  if (!people)
    return <LoadingDialog title="Who takes part" failure={failure} retry={retry} {...props} />;
  return <ParticipantsForm people={people} {...props} />;
}

function ParticipantsForm({ assessment, people, opener, onClose }: Props & { people: Member[] }) {
  const { slug: org, membershipId: me, role } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const router = useRouter();
  // It may be loaded again while this is open. Only what this person changed is sent.
  const [before] = useState(() => assessment.participants.map(({ id }) => id));
  const [chosen, setChosen] = useState(before);
  const leaving = role !== 'admin' && before.includes(me) && !chosen.includes(me);

  const change = useMutation({
    mutationFn: () => {
      const { added, removed } = difference(before, chosen);
      return call(assessments.changeParticipants, {
        params: { org, id: assessment.id },
        body: { add: added, remove: removed },
      });
    },
    onSuccess: (saved) => {
      if (leaving) {
        forgetWork(client, org);
        announce(`Saved. You no longer take part in ${assessment.name}.`);
        router.replace(assessmentsPath(org));
        return;
      }
      putAssessment(client, org, saved);
      announce('Saved who takes part.');
      onClose();
    },
    onError: () => void refreshWork(client, org),
  });

  return (
    <FormDialog
      title="Who takes part"
      action="Save the people"
      pending={change.isPending || change.isSuccess}
      problem={change.error?.message}
      onSubmit={(event) => {
        event.preventDefault();
        if (!change.isPending) change.mutate();
      }}
      onClose={onClose}
      opener={opener}
    >
      <PickList
        legend="People"
        hint="They see the assessment with all its findings and evidence, and can record both."
        none="Nobody else is here yet."
        choices={withFormer<{ id: string; name: string }>(people, assessment.participants).map(
          ({ id, name }) => ({ id, name }),
        )}
        chosen={chosen}
        onChange={setChosen}
      />
      <p role="status" className="empty:hidden">
        {leaving && (
          <Flag Icon={TriangleAlert}>You will lose access to this assessment yourself</Flag>
        )}
      </p>
    </FormDialog>
  );
}
