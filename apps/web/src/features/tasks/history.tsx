'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { LoadMore } from '@/components/load-more';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { moment } from '@/lib/format';
import { Actor } from './actor';
import { historyWords } from './history-words';
import type { historyQuery } from './queries';

export type HistoryQuery = ReturnType<typeof historyQuery>;

/** Of a task or a finding, newest first. */
export function History({ query }: { query: HistoryQuery }) {
  const history = useInfiniteQuery(query);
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
                  <Actor event={event} /> {historyWords(event)}.
                  {event.reason && (
                    <span className="block text-sm text-soft">Reason: {event.reason}</span>
                  )}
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
