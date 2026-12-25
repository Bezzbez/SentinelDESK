import type { Column } from '@/components/ui/table';

/** "-priority" is from the highest down. */
export type Sort<Key extends string = string> = Key | `-${Key}`;

export interface Sorting<S extends string> {
  sort: S;
  onSort: (sort: S) => void;
  /** What each order is called. The first one of a column is what its heading starts with. */
  words: Record<S, string>;
}

/** A heading that sorts the list, or plain words where the list has a fixed order. */
export function sortedColumn<S extends string>(
  name: string,
  key: S,
  sorting: Sorting<S> | undefined,
): Column {
  if (!sorting) return name;
  const { sort, onSort, words } = sorting;
  const isKey = (one: string) => one === key || one === `-${key}`;
  const both = (Object.keys(words) as S[]).filter(isKey);
  const next = both.find((one) => one !== sort) ?? key;
  return {
    name,
    order: !isKey(sort) ? undefined : sort.startsWith('-') ? 'descending' : 'ascending',
    advice: `Sort by: ${words[next]}`,
    onSort: () => onSort(next),
  };
}
