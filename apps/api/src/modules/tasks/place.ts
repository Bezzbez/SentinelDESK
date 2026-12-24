import { Id } from '@sentineldesk/contracts';
import { invalid } from '../../core/errors';
import { fromCursor } from '../../core/paging';

/** Every list here is sorted by a date and then by id. */
export interface Place {
  date: Date;
  id: string;
}
export const placeOf = (date: Date, id: string) => [date.toISOString(), id];

/** Anyone can write a cursor by hand, and PostgreSQL refuses ids and years it does not know. */
export function toPlace(cursor: string | undefined): Place | null {
  const values = fromCursor(cursor, 2);
  if (!values) return null;
  const date = new Date(values[0]!);
  const year = date.getUTCFullYear();
  if (!(year >= 1 && year <= 9999) || !Id.safeParse(values[1]).success)
    throw invalid('This page link is not valid. Start again from the first page.');
  return { date, id: values[1]! };
}
