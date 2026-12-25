'use client';

import type { Finding } from '@sentineldesk/contracts';
import { useInfiniteQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { Empty } from '@/components/empty';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { SeverityName } from '@/components/severity';
import { Button, buttonStyle } from '@/components/ui/button';
import { findingPath, findingsPath, projectPath, taskPath } from '@/lib/paths';
import { useHydrated } from '@/lib/use-hydrated';
import { count, sd } from '@/lib/words';
import { Chain } from '../findings/chain';
import { Due } from '../findings/finding-parts';
import { FindingsHeader } from '../findings/findings-header';
import { findingsQuery } from '../findings/queries';
import { useOrganization } from '../shell/organization';
import { Drawing } from './drawing';
import { nodeIds, onMap } from './layout';
import { Outline } from './outline';

export function FindingMap() {
  const { slug: org } = useOrganization();
  const wanted = Number(useSearchParams().get('finding')) || undefined;
  const query = useInfiniteQuery(findingsQuery(org, onMap));
  const { data: found } = query;
  const hydrated = useHydrated();
  const [chosen, setChosen] = useState(wanted ? `finding ${wanted}` : undefined);
  // Drawn when someone opens it: with a hundred findings it is most of the page.
  const [listed, setListed] = useState(false);
  const choose = useCallback(
    (id: string) => setChosen((before) => (before === id ? undefined : id)),
    [],
  );
  const missing = wanted && found && !found.some(({ number }) => number === wanted);

  return (
    <div className="grid grid-cols-1 gap-6">
      <FindingsHeader current="map" />
      {missing && (
        <p className="rounded-xl border border-field bg-navy px-5 py-4">
          {sd(wanted)} is not on the map. The map shows open findings only.
        </p>
      )}
      {found ? (
        found.length ? (
          <div className="@container grid grid-cols-1 gap-4">
            {query.hasNextPage && (
              <p className="text-soft">
                These are the {onMap.limit} most serious open findings. The{' '}
                <Link href={findingsPath(org)} className="text-blue underline">
                  list
                </Link>{' '}
                has all of them.
              </p>
            )}
            <div className="hidden gap-4 @3xl:grid">
              <Chosen findings={found} chosen={chosen} onClear={() => setChosen(undefined)} />
              {/* Its places are style attributes, which the server may not send. */}
              {hydrated ? (
                <Drawing findings={found} chosen={chosen} onChoose={choose} />
              ) : (
                <Loading what="Loading the map" />
              )}
              <details
                className="rounded-xl border border-line bg-panel"
                onToggle={({ currentTarget }) => setListed(currentTarget.open)}
              >
                <summary className="flex min-h-13 cursor-pointer items-center px-5 font-medium">
                  The same as a list
                </summary>
                {listed && (
                  <div className="border-t border-line p-5">
                    <Outline findings={found} />
                  </div>
                )}
              </details>
            </div>
            <div className="@3xl:hidden">
              <Outline findings={found} wanted={wanted} />
            </div>
          </div>
        ) : (
          <Empty title="No open findings">
            The map shows how open findings, the tasks that fix them and the systems they are in
            belong together.
          </Empty>
        )
      ) : query.isError ? (
        <LoadProblem failure={query.error} retry={query.refetch} />
      ) : (
        <Loading what="Loading the map" />
      )}
    </div>
  );
}

interface Chosen {
  findings: Finding[];
  chosen: string | undefined;
}

/** What the chosen box is, with the way to its page. */
function Chosen({ findings, chosen, onClear }: Chosen & { onClear: () => void }) {
  const { slug: org } = useOrganization();
  const through = findings.filter((finding) =>
    Object.values(nodeIds(finding)).some((id) => id === chosen),
  );
  const first = through[0];
  if (!chosen || !first)
    return (
      <p role="status" className="text-soft">
        Choose a box to see what it belongs to. A dashed line means that a finding is due before its
        task ends.
      </p>
    );
  const kind = chosen.split(' ')[0];
  const page =
    kind === 'project' && first.task
      ? { name: first.task.project.name, href: projectPath(org, first.task.project.slug) }
      : kind === 'task' && first.task
        ? { name: first.task.title, href: taskPath(org, first.task.id) }
        : kind === 'system'
          ? { name: first.system.name }
          : { name: `${sd(first.number)} ${first.title}`, href: findingPath(org, first.number) };
  const single = kind === 'finding' || kind === 'none' || kind === 'hidden';

  return (
    <section aria-label="Chosen" className="lit grid grid-cols-1 gap-4 rounded-xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div role="status" className="min-w-0 flex-[1_1_18rem]">
          <h2 className="text-xl wrap-anywhere">{page.name}</h2>
          {single ? (
            <p className="mt-1 flex flex-wrap gap-x-5">
              <SeverityName severity={first.severity} />
              <span className="flex gap-1.5">
                Due <Due finding={first} />
              </span>
            </p>
          ) : (
            <p className="mt-1 text-soft">{count(through.length, 'open finding')} on this map</p>
          )}
        </div>
        <div className="flex gap-3">
          <Button look="plain" onClick={onClear}>
            Clear
          </Button>
          {page.href && (
            <Link href={page.href} className={buttonStyle({ look: 'quiet' })}>
              Open
            </Link>
          )}
        </div>
      </div>
      {single && <Chain finding={first} />}
    </section>
  );
}
