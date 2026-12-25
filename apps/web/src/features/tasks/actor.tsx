import type { HistoryEvent } from '@sentineldesk/contracts';

/** Who did it, under the name they had. Names can change, so today's name is told too. */
export function Actor({ event: { actor, actorNow } }: { event: HistoryEvent }) {
  return (
    <>
      <span className="font-medium">{actor}</span>
      {actorNow && ` (now called ${actorNow})`}
    </>
  );
}
