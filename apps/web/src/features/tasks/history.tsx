'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { LoadMore } from '@/components/load-more';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { moment } from '@/lib/format';
import { useOrganization } from '../shell/organization';
import { historyWords } from './history-words';
import { historyQuery } from './queries';

export function History({ taskId }: { taskId: string }) {
  const { slug: org } = useOrganization();
  const history = useInfiniteQuery(historyQuery(org, taskId));
  return (
    <section aria-labelledby="history" className="grid content-start gap-4 lg:col-start-2">
      <h2 id="history" className="text-xl">
        History
      </h2>
      {history.data ? (
        history.data.length ? (
          <>
            <ol className="grid gap-3">
              {history.data.map((event) => (
                <li key={event.id} className="leading-snug wrap-anywhere">
                  <span className="font-medium">{event.actor}</span>
                  {event.actorNow && ` (now called ${event.actorNow})`} {historyWords(event)}.
                  <time dateTime={event.at} className="block text-sm text-soft">
                    {moment(event.at)}
                  </time>
                </li>
              ))}
            </ol>
            <LoadMore
              query={history}
              action="Show older changes"
              end="That is the whole history."
            />
          </>
        ) : (
          <p className="text-soft">Nothing has changed yet.</p>
        )
      ) : history.isError ? (
        <LoadProblem failure={history.error} retry={history.refetch} />
      ) : (
        <Loading what="Loading the history" className="py-6" />
      )}
    </section>
  );
}
