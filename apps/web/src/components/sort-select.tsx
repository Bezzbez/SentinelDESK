import type { ReactNode } from 'react';
import type { Sorting } from '@/lib/sorting';
import { Filter, Select } from './ui/field';

interface Props<S extends string> extends Omit<Sorting<S>, 'words'> {
  /** Only the orders that the person may choose. */
  words: Partial<Record<S, string>>;
}

/** For lists whose table has become cards, which have no headings to sort by. */
export function SortSelect<S extends string>({ sort, onSort, words }: Props<S>) {
  return (
    <div className="contents columns:hidden">
      <Filter name="Sort by">
        <Select
          aria-label="Sort by"
          value={sort}
          onChange={(event) => onSort(event.target.value as S)}
        >
          {(Object.keys(words) as S[]).map((one) => (
            <option key={one} value={one}>
              {words[one]}
            </option>
          ))}
        </Select>
      </Filter>
    </div>
  );
}

/** As wide as the inside of a table below it, so that both change their form at the same width. */
export const AboveTable = ({ children }: { children: ReactNode }) => (
  <div className="@container/table mr-[2px]">{children}</div>
);
