import { Id } from '@sentineldesk/contracts';
import { invalid } from './errors';
import { fromCursor } from './paging';

const unusable = () => invalid('This page link is not valid. Start again from the first page.');

/**
 * For lists sorted by name and then by id. The place is the name that was shown, not a row that is
 * looked up, so a list goes on after someone left it and a made-up id tells nothing.
 */
export interface NamePlace {
  name: string;
  id: string;
}
export const namePlaceOf = ({ name, id }: NamePlace) => [name, id];

export function toNamePlace(cursor: string | undefined): NamePlace | null {
  const values = fromCursor(cursor, 2);
  if (!values) return null;
  if (!Id.safeParse(values[1]).success) throw unusable();
  return { name: values[0]!, id: values[1]! };
}

/** For lists sorted by a date and then by id. */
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
  if (!(year >= 1 && year <= 9999) || !Id.safeParse(values[1]).success) throw unusable();
  return { date, id: values[1]! };
}
