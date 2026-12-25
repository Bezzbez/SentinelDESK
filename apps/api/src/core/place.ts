import { Id } from '@sentineldesk/contracts';
import { invalid } from './errors';
import { fromCursor } from './paging';

export const unusable = () =>
  invalid('This page link is not valid. Start again from the first page.');

/** Anyone can write a cursor by hand, and PostgreSQL refuses ids and years it does not know. */
export function readDate(text: string): Date {
  const date = new Date(text);
  const year = date.getUTCFullYear();
  if (!(year >= 1 && year <= 9999)) throw unusable();
  return date;
}
export function readId(text: string): string {
  if (!Id.safeParse(text).success) throw unusable();
  return text;
}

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
  return values && { name: values[0]!, id: readId(values[1]!) };
}

/** For lists sorted by a date and then by id. */
export interface Place {
  date: Date;
  id: string;
}
export const placeOf = (date: Date, id: string) => [date.toISOString(), id];

export function toPlace(cursor: string | undefined): Place | null {
  const values = fromCursor(cursor, 2);
  return values && { date: readDate(values[0]!), id: readId(values[1]!) };
}
