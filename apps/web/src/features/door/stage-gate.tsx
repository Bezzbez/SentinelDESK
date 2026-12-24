'use client';

import type { Me, SessionStage } from '@sentineldesk/contracts';
import type { ReactNode } from 'react';
import { Go } from '@/components/go';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { stagePath } from '@/lib/paths';
import { useMe } from '@/lib/session';

/** Shows a sign-in step only to someone who is at that step. */
export function StageGate({
  stage,
  children,
}: {
  stage: SessionStage;
  children: (me: Me) => ReactNode;
}) {
  const me = useMe();
  if (me.isPending) return <Loading what="Loading" />;
  if (me.isError) return <LoadProblem failure={me.error} retry={me.refetch} />;
  if (me.data.stage !== stage) return <Go to={stagePath[me.data.stage]} />;
  return children(me.data);
}
