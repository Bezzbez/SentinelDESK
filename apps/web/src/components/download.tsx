'use client';

import { useMutation } from '@tanstack/react-query';
import { Download as Icon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Download as Made } from '@/lib/api';
import { saveFile } from '@/lib/save-file';
import { count } from '@/lib/words';
import { useAnnounce } from './announcer';
import { Button } from './ui/button';
import { Notice, Problem } from './ui/notice';

interface Props<Query> {
  /** What the list shows now. A message about an earlier list goes away. */
  query: Query;
  get: (query: Query) => Promise<Made>;
  /** One row, such as "task". */
  what: string;
  /** Nothing to download, or not allowed. */
  hidden?: boolean;
  /** Stands beside the button: how many rows there are. */
  children: ReactNode;
}

/** The line above a list, with a button for the same rows as a file. */
export function Download<Query>({ query, get, what, hidden, children }: Props<Query>) {
  const announce = useAnnounce();
  const { mutate, isPending, variables, error, data } = useMutation({
    mutationFn: get,
    onSuccess: (made) => {
      saveFile(made.file, made.name);
      if (!made.cut) announce(`Downloaded ${count(made.rows, what)}.`);
    },
  });
  const current = !hidden && JSON.stringify(variables) === JSON.stringify(query);
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {children}
        {!hidden && (
          <Button look="quiet" busy={isPending} onClick={() => mutate(query)}>
            <Icon aria-hidden="true" className="size-4" />
            {isPending ? 'Making the file' : 'Download as CSV'}
          </Button>
        )}
      </div>
      <Problem>{current && error?.message}</Problem>
      {current && data?.cut && (
        <Notice>
          The file has only the first {count(data.rows, what)}. To get the rest, choose filters and
          download again.
        </Notice>
      )}
    </div>
  );
}
