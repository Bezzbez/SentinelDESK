import { invalid } from './errors';

/** The place after the last row of a page, as the values the list is sorted by. */
export const toCursor = (values: string[]) =>
  Buffer.from(JSON.stringify(values)).toString('base64url');

/** Null for the first page. A cursor only skips rows; what may be seen is decided elsewhere. */
export function fromCursor(cursor: string | undefined, count: number): string[] | null {
  if (cursor === undefined) return null;
  try {
    const values: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    if (
      Array.isArray(values) &&
      values.length === count &&
      values.every((v): v is string => typeof v === 'string' && !v.includes('\0'))
    )
      return values;
  } catch {
    // Falls through to the same answer.
  }
  throw invalid('This page link is not valid. Start again from the first page.');
}

/** Ask the database for one row more than the limit. The extra one shows that there is a next page. */
export function toPage<T>(rows: T[], limit: number, sortedBy: (row: T) => string[]) {
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return { page, next: rows.length > limit && last ? toCursor(sortedBy(last)) : null };
}
