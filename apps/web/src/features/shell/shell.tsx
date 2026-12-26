'use client';

import type { Me } from '@sentineldesk/contracts';
import { useParams, usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Go } from '@/components/go';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { forgetPlace, keepPlace } from '@/lib/kept-place';
import { useMe, useSignOutElsewhere } from '@/lib/session';
import { SearchDialog } from '../search/search-dialog';
import { useSearchKeys } from '../search/shortcuts';
import { useUnread } from '../notifications/queries';
import { usePagePrepared, type FirstAnswer } from './prepare';
import { BottomBar, Sidebar, TopBar } from './navigation';
import { useEarly } from './use-early';

interface Props {
  /** What the web server already asked the API for this page. */
  first?: FirstAnswer[];
  children: ReactNode;
}

/** The frame of every work page. */
export function Shell({ first = [], children }: Props) {
  usePagePrepared(first);
  useEarly();
  const me = useMe();
  useSignOutElsewhere();

  if (me.isPending)
    return <Loading what="Opening your workspace" className="min-h-dvh content-center" />;
  if (!me.data)
    return (
      <main className="p-6">
        <h1 className="sr-only">SentinelDesk</h1>
        <LoadProblem failure={me.error} retry={me.refetch} />
      </main>
    );
  if (me.data.stage !== 'full') return <FinishSignIn />;
  return <Frame me={me.data}>{children}</Frame>;
}

function FinishSignIn() {
  useEffect(() => keepPlace(), []);
  return <Go to="/" />;
}

/** The light on the paper behind the page: globals.css. */
const areaOf = (path: string) =>
  /^\/o\/[^/]+\/findings/.test(path)
    ? 'security'
    : /^\/o\/[^/]+(\/(projects|tasks).*)?$/.test(path)
      ? 'work'
      : undefined;

function Frame({ me, children }: { me: Me; children: ReactNode }) {
  const { org } = useParams<{ org?: string }>();
  // Some pages have no organization in the address: stay in the one you came from.
  const [latest, setLatest] = useState(org);
  if (org && org !== latest) setLatest(org);
  const { organizations } = me;
  const current = organizations.find(({ slug }) => slug === (org ?? latest)) ?? organizations[0];
  const unread = useUnread(current?.slug);
  const [searching, setSearching] = useState(false);
  const searchedFrom = useRef<HTMLElement>(null);
  const search = (from: Element | null) => {
    if (!current) return;
    searchedFrom.current = from instanceof HTMLElement && from !== document.body ? from : null;
    setSearching(true);
  };
  useSearchKeys(() => search(document.activeElement));
  // Whoever sees a work page has arrived.
  useEffect(forgetPlace, []);

  return (
    <div
      data-area={areaOf(usePathname())}
      className="min-h-dvh pb-20 tight:pb-14 md:grid md:grid-cols-[14rem_minmax(0,1fr)] md:pb-0 print:block print:p-0"
    >
      <a
        href="#content"
        className="sr-only z-30 rounded-lg bg-ink px-4 py-3 font-semibold text-bg focus:not-sr-only focus:fixed focus:inset-x-3 focus:top-3 focus:w-fit"
      >
        Skip to the content
      </a>
      <TopBar me={me} current={current} unread={unread} onSearch={search} />
      <Sidebar me={me} current={current} unread={unread} onSearch={search} />
      {/* Each page arrives gently. The loading mark has its own, slower entrance. */}
      <main
        id="content"
        tabIndex={-1}
        className="*:not-[.animate-late]:animate-rise min-w-0 px-4 pt-6 pb-12 outline-none sm:px-6 print:p-0"
      >
        {children}
      </main>
      <BottomBar me={me} current={current} />
      {searching && current && (
        <SearchDialog
          key={current.slug}
          organization={current}
          opener={searchedFrom}
          onClose={() => setSearching(false)}
        />
      )}
    </div>
  );
}
