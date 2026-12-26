import { mostFileRows } from '@sentineldesk/contracts';

/** What a route with `file: 'csv'` returns. */
export interface CsvFile {
  name: string;
  body: Buffer;
  rows: number;
  /** There were more rows than fit. */
  cut: boolean;
}
/** The name of each column and its value. Numbers and days are ours, texts can be anyone's. */
export type Columns<Row> = Record<string, (row: Row) => string | number | null>;

const pageRows = 500;
/** Reached only when thousands of rows have very long texts. */
const mostBytes = 10 * 1024 * 1024;

/**
 * Excel runs a cell that starts like a formula, so an apostrophe in front makes it a text. Where a
 * semicolon separates cells, such as in Sweden, Excel also cuts our cells at each semicolon, tab
 * and line, so the pieces after those must not start like a formula either.
 */
const harmless = (text: string) =>
  text
    .replace(/^(?=\s*[=+\-@\t\r\n\0＝＋－＠])/, "'")
    .replace(/([;\t\r\n][";\s]*)([=+\-@＝＋－＠])?/g, (_, gap: string, sign?: string) =>
      sign ? `${gap}'${sign}` : gap,
    );

/** RFC 4180: quotes around what could be read wrongly, and every quote inside twice. */
export function csvCell(value: string | number | null): string {
  if (typeof value !== 'string') return value === null ? '' : String(value);
  const text = harmless(value);
  return /[",;\t\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
const line = (cells: (string | number | null)[]) => `${cells.map(csvCell).join(',')}\r\n`;

/**
 * Reads a list page by page and keeps only the finished bytes. The file is complete before any of
 * it is sent: a problem still gets an answer in words, and a slow reader holds no connection to
 * the database.
 */
export async function toCsv<Row>(
  columns: Columns<Row>,
  read: (page: {
    cursor: string | undefined;
    limit: number;
  }) => Promise<{ rows: Row[]; next: string | null }>,
): Promise<Omit<CsvFile, 'name'>> {
  // The mark at the start tells Excel that these are not only English letters.
  const parts = [Buffer.from(`\uFEFF${line(Object.keys(columns))}`)];
  let bytes = parts[0]!.length;
  const done = (cut: boolean) => ({ body: Buffer.concat(parts), rows: parts.length - 1, cut });

  let cursor: string | undefined;
  do {
    const limit = Math.min(pageRows, mostFileRows - parts.length + 1);
    const { rows, next } = await read({ cursor, limit });
    for (const row of rows) {
      const part = Buffer.from(line(Object.values(columns).map((value) => value(row))));
      bytes += part.length;
      if (bytes > mostBytes) return done(true);
      parts.push(part);
    }
    cursor = next ?? undefined;
  } while (cursor && parts.length <= mostFileRows);
  return done(cursor !== undefined);
}

/** Made only of our own words, the address of the organization and a day, so it is safe anywhere. */
export const fileName = (what: string, slug: string, day: string, file: Omit<CsvFile, 'name'>) =>
  `${what}-${slug}-${day}${file.cut ? `-first-${file.rows}` : ''}.csv`;

/** "in_progress" is "In progress". */
export const inWords = (code: string) =>
  code.charAt(0).toUpperCase() + code.slice(1).replaceAll('_', ' ');

const isId = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

/**
 * For the audit trail: which filters a file was made with, such as "severity high, open". An id
 * tells a reader nothing, so there it says only that one was chosen.
 */
export function filterWords(query: Record<string, string | boolean | undefined>) {
  const words = Object.entries(query).flatMap(([name, value]) => {
    if (value === undefined || value === '' || name === 'sort') return [];
    const what = name.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);
    if (value === true) return [what];
    if (value === false) return [`not ${what}`];
    return [`${what} ${isId(value) ? '(one chosen)' : value.replaceAll('_', ' ')}`];
  });
  return words.length ? { filters: { from: null, to: words.join(', ') } } : {};
}
