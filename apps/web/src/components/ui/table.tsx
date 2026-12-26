import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { Children, isValidElement, useRef, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useCloseGap } from '@/lib/use-close-gap';

interface SortedColumn {
  name: string;
  /** Set on the column that the list is sorted by. */
  order: 'ascending' | 'descending' | undefined;
  /** What choosing it does. */
  advice: string;
  onSort: () => void;
}
export type Column = string | SortedColumn;

/**
 * A table that becomes labelled rows where its columns do not fit (globals.css, "columns").
 * The roles are written out because changing `display` makes some browsers forget them.
 */
export function Table({
  label,
  columns,
  children,
}: {
  label: string;
  columns: Column[];
  children: ReactNode;
}) {
  const body = useRef<HTMLTableSectionElement>(null);
  useCloseGap(
    body,
    Children.toArray(children).map((row) => (isValidElement(row) ? String(row.key) : '')),
  );
  return (
    <div className="@container/table overflow-x-auto rounded-xl border border-line bg-panel">
      <table role="table" aria-label={label} className="w-full border-collapse rows:block">
        <thead role="rowgroup" className="rows:sr-only">
          <tr role="row">
            {columns.map((column) =>
              typeof column === 'string' ? (
                <th
                  key={column}
                  role="columnheader"
                  scope="col"
                  className="border-b border-line px-4 py-3 text-left text-sm font-medium text-soft"
                >
                  {column}
                </th>
              ) : (
                <SortedHeading key={column.name} {...column} />
              ),
            )}
          </tr>
        </thead>
        <tbody ref={body} role="rowgroup" className="rows:block">
          {children}
        </tbody>
      </table>
    </div>
  );
}

function SortedHeading({ name, order, advice, onSort }: SortedColumn) {
  const Icon = !order ? ChevronsUpDown : order === 'ascending' ? ArrowUp : ArrowDown;
  return (
    <th
      role="columnheader"
      scope="col"
      aria-sort={order}
      data-label={name}
      // Nobody can see the headings of cards, so a button there would hide the focus.
      className="border-b border-line px-4 text-left text-sm font-medium text-soft rows:before:content-[attr(data-label)]"
    >
      <button
        type="button"
        title={advice}
        onClick={onSort}
        className={cn(
          'inline-flex min-h-11 items-center gap-1 whitespace-nowrap transition-colors duration-fast hover:text-ink rows:hidden',
          order && 'text-ink',
        )}
      >
        {name}
        <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      </button>
    </th>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return (
    <tr
      role="row"
      className="not-first:border-t not-first:border-line transition-colors duration-fast hover:bg-navy rows:flex rows:flex-wrap rows:items-baseline rows:gap-x-5 rows:gap-y-1 rows:px-4 rows:py-3"
    >
      {children}
    </tr>
  );
}

/** `label` repeats the column name in front of the value there. */
export function Cell({ label, className, ...rest }: ComponentProps<'td'> & { label?: string }) {
  return (
    <td
      role="cell"
      data-label={label}
      className={cn(
        'px-4 py-3 align-middle rows:min-w-0 rows:px-0 rows:py-0.5 rows:empty:hidden',
        label
          ? 'rows:inline-flex rows:max-w-full rows:items-baseline rows:gap-1.5 rows:before:shrink-0 rows:before:text-sm rows:before:text-soft rows:before:content-[attr(data-label)]'
          : 'rows:basis-full',
        className,
      )}
      {...rest}
    />
  );
}
