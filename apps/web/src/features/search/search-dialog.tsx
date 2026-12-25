'use client';

import { mostSearchText, searchPause } from '@sentineldesk/contracts';
import { useQuery } from '@tanstack/react-query';
import { SearchIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useState, type KeyboardEvent, type RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/cn';
import { count } from '@/lib/words';
import type { MyOrganization } from '../shell/organization';
import { foundQuery } from './queries';
import { groupsOf, hasMore, type Group, type Result } from './results';
import { letSlashOpen, slashOpens } from './shortcuts';

interface Props {
  organization: MyOrganization;
  opener: RefObject<HTMLElement | null>;
  onClose: () => void;
}

/** One field for everything the person can open. The API decides what that is. */
export function SearchDialog({ organization: { slug: org, role }, opener, onClose }: Props) {
  const router = useRouter();
  const listId = useId();
  const [text, setText] = useState('');
  const wanted = text.trim();
  /** What was sent. It follows the field after a short pause. */
  const [asked, setAsked] = useState('');
  /** The text that Enter was pressed for before its answer was there. */
  const [enteredFor, setEnteredFor] = useState<string>();
  /** The one that the arrow keys or the mouse chose. */
  const [chosen, setChosen] = useState<string>();

  const { data, isPlaceholderData, isFetching, error, refetch } = useQuery(foundQuery(org, asked));
  const waiting = wanted !== asked || isPlaceholderData || (isFetching && !data);
  const groups = wanted && data ? groupsOf(org, data) : [];
  const results = groups.flatMap((group) => group.results);
  // The first is chosen from the start, so Enter always opens the best match.
  const active = results.find(({ key }) => key === chosen) ?? results[0];
  const idOf = ({ key }: Result) => `${listId}-${key}`;

  useEffect(() => {
    if (wanted === asked) return;
    const timer = setTimeout(() => setAsked(wanted), searchPause);
    return () => clearTimeout(timer);
  }, [wanted, asked]);

  const leave = () => {
    // The page that opens is where the person goes on, not the control that opened this.
    opener.current = document.getElementById('content');
    onClose();
  };
  const open = (href: string) => {
    router.push(href);
    leave();
  };

  const enteredHref = !waiting && enteredFor === wanted ? active?.href : undefined;
  useEffect(() => {
    if (enteredHref) open(enteredHref);
    // Only the answer that Enter waited for counts, not a new `open`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enteredHref]);

  const move = (by: number) => {
    if (!active) return;
    const next = results.at((results.indexOf(active) + by) % results.length)!;
    setChosen(next.key);
    document.getElementById(idOf(next))?.scrollIntoView({ block: 'nearest' });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // Enter and the arrows first belong to whoever writes with an input method.
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown') move(1);
    else if (event.key === 'ArrowUp') move(-1);
    else if (event.key !== 'Enter') return;
    else if (active && (!waiting || chosen === active.key)) open(active.href);
    else if (wanted) {
      setAsked(wanted);
      setEnteredFor(wanted);
    }
    event.preventDefault();
  };

  return (
    <Modal title="Search" opener={opener} onClose={onClose} hanging>
      <div className="relative">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-soft"
        />
        <Input
          role="combobox"
          aria-label="Search the organization"
          aria-describedby={`${listId}-hint`}
          aria-autocomplete="list"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-activedescendant={active && idOf(active)}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={mostSearchText}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setChosen(undefined);
            setEnteredFor(undefined);
          }}
          onKeyDown={onKeyDown}
          className="pl-11"
        />
      </div>
      <p id={`${listId}-hint`} className={cn('text-sm text-soft', wanted && 'sr-only')}>
        A number such as SD-4821, or part of a title or a name. You find findings, tasks, projects,
        assessments{role !== 'member' && ', systems'} and people.
      </p>
      <div role="status" className="text-sm text-soft empty:hidden">
        {!wanted || error ? null : waiting ? (
          'Searching'
        ) : results.length ? (
          data && hasMore(data) ? (
            `The first ${results.length} results. Type more to find others.`
          ) : (
            count(results.length, 'result')
          )
        ) : (
          <>
            <span className="block text-base font-medium wrap-anywhere text-ink">
              Nothing found for “{wanted}”
            </span>{' '}
            Try another word, or fewer of them. You only find what you have access to.
          </>
        )}
      </div>
      {wanted && error && !waiting && (
        <div role="alert" className="grid justify-items-start gap-3">
          <p>
            <span className="block font-medium">The search didn&apos;t work</span>
            <span className="text-soft">{error.message}</span>
          </p>
          <Button look="quiet" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      )}
      <div
        role="listbox"
        id={listId}
        aria-label="Results"
        aria-busy={waiting}
        className={cn(
          'relative -mx-3 min-h-0 overflow-y-auto overscroll-contain transition-opacity duration-150 empty:hidden',
          waiting && 'opacity-60',
        )}
      >
        {groups.map((group) => (
          <Results
            key={group.name}
            group={group}
            active={active}
            idOf={idOf}
            onPoint={({ key }) => setChosen(key)}
            onOpen={leave}
          />
        ))}
      </div>
      <Footer onClose={onClose} />
    </Modal>
  );
}

interface ResultsProps {
  group: Group;
  active: Result | undefined;
  idOf: (result: Result) => string;
  onPoint: (result: Result) => void;
  onOpen: () => void;
}

function Results({ group: { name, results }, active, idOf, onPoint, onOpen }: ResultsProps) {
  const nameId = useId();
  return (
    <div role="group" aria-labelledby={nameId} className="not-first:mt-2">
      <div id={nameId} role="presentation" className="px-3 py-1 text-sm font-medium text-soft">
        {name}
      </div>
      {results.map((result) => (
        <Link
          key={result.key}
          id={idOf(result)}
          href={result.href}
          role="option"
          aria-selected={result === active}
          // The field keeps the focus, and names the chosen one to screen readers.
          tabIndex={-1}
          onMouseMove={() => result !== active && onPoint(result)}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            // With one of these keys the page opens in another tab, and the search stays.
            if (!event.ctrlKey && !event.metaKey && !event.shiftKey) onOpen();
          }}
          className="flex min-h-11 flex-wrap items-center gap-x-4 rounded-lg px-3 py-2 leading-snug aria-selected:bg-line"
        >
          <span className="min-w-0 flex-[1_1_16rem] font-medium wrap-anywhere">{result.name}</span>{' '}
          <span className="inline-flex min-w-0 items-center gap-2 text-sm wrap-anywhere text-soft">
            {result.facts}
          </span>
        </Link>
      ))}
    </div>
  );
}

function Footer({ onClose }: Pick<Props, 'onClose'>) {
  const [slash, setSlash] = useState(slashOpens);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line pt-3 sm:pt-4">
      <label className="flex min-h-11 items-center gap-3 text-sm text-soft pointer-coarse:hidden">
        <input
          type="checkbox"
          data-saved-at-once
          checked={slash}
          onChange={({ target: { checked } }) => {
            letSlashOpen(checked);
            setSlash(checked);
          }}
          className="size-5 shrink-0 accent-blue"
        />
        The / key opens this too
      </label>
      <Button look="quiet" onClick={onClose}>
        Close
      </Button>
    </div>
  );
}
