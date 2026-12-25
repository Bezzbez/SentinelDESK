import { FindingNumber } from '@sentineldesk/contracts';
import { fromCursor } from './paging';
import { readDate, readId, unusable } from './place';

/** Lists that can be sorted in several ways. The order is made of columns, compared in turn. */
export type Direction = 'asc' | 'desc';

export interface Column<Row, Where, OrderBy> {
  /** The value of a row, as it goes into the cursor. */
  text: (row: Row) => string;
  /** The rows with the value of a cursor, and those after it. */
  at: (text: string, direction: Direction) => { same: Where; after: Where };
  by: (direction: Direction) => OrderBy;
}

export type Compared<V> = { equals: V } | { gt: V } | { lt: V };
/** A column whose values the database compares. `read` refuses what no row can have. */
const compared =
  <V>(write: (value: V) => string, read: (text: string) => V) =>
  <Row, Where, OrderBy>(
    of: (row: Row) => V,
    where: (is: Compared<V>) => Where,
    by: (direction: Direction) => OrderBy,
  ): Column<Row, Where, OrderBy> => ({
    text: (row) => write(of(row)),
    at: (text, direction) => {
      const value = read(text);
      return {
        same: where({ equals: value }),
        after: where(direction === 'asc' ? { gt: value } : { lt: value }),
      };
    },
    by,
  });

export const byText = compared<string>(
  (text) => text,
  (text) => text,
);
export const byId = compared<string>((id) => id, readId);
export const byDate = compared<Date>((date) => date.toISOString(), readDate);
export const byNumber = compared<number>(String, (text) => {
  const { success, data } = FindingNumber.safeParse(text);
  if (!success) throw unusable();
  return data;
});

/** A column with a few known values, the lowest first. Prisma cannot ask which one is greater. */
export const byRank = <V extends string, Row, Where, OrderBy>(
  ranks: readonly V[],
  of: (row: Row) => V,
  where: (is: { in: V[] }) => Where,
  by: (direction: Direction) => OrderBy,
): Column<Row, Where, OrderBy> => ({
  text: of,
  at: (text, direction) => {
    const rank = ranks.findIndex((one) => one === text);
    if (rank < 0) throw unusable();
    return {
      same: where({ in: [ranks[rank]!] }),
      after: where({ in: direction === 'asc' ? ranks.slice(rank + 1) : ranks.slice(0, rank) }),
    };
  },
  by,
});

export const reversed = (direction: Direction): Direction => (direction === 'asc' ? 'desc' : 'asc');

/** "-title" is the title, downwards. */
export const directionOf = <Key extends string>(sort: Key | `-${Key}`): [Key, Direction] =>
  sort.startsWith('-') ? [sort.slice(1) as Key, 'desc'] : [sort as Key, 'asc'];

/**
 * An order in which no two rows are equal, because its last column is unique. The cursor holds the
 * values that were shown and no row is looked up, so a list goes on after its last row changed.
 */
export function orderOf<Row, Where, OrderBy>(columns: [Column<Row, Where, OrderBy>, Direction][]) {
  return {
    orderBy: columns.map(([column, direction]) => column.by(direction)),
    placeOf: (row: Row) => columns.map(([column]) => column.text(row)),
    /** Null for the first page. */
    toPlace: (cursor: string | undefined) => fromCursor(cursor, columns.length),
    /** The rows after a place: greater in one column, and the same in all before it. */
    after: (place: string[] | null): { OR?: { AND: Where[] }[] } => {
      if (!place) return {};
      const at = columns.map(([column, direction], i) => column.at(place[i]!, direction));
      return {
        OR: at.map(({ after }, i) => ({ AND: [...at.slice(0, i).map(({ same }) => same), after] })),
      };
    },
  };
}
