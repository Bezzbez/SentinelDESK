import { mostFileRows } from '@sentineldesk/contracts';
import { describe, expect, it } from 'vitest';
import { readCsv } from '../../test/csv';
import { csvCell, toCsv } from './csv';

describe('one cell', () => {
  it.each([
    ['=1+1', "'=1+1"],
    ['+46 70 123', "'+46 70 123"],
    ['-2', "'-2"],
    ['@SUM(A1)', "'@SUM(A1)"],
    ['  =1+1', "'  =1+1"],
    ['＝1+1', "'＝1+1"],
    ['\t=1+1', "'\t'=1+1"],
    ['\r=1+1', "'\r'=1+1"],
    ['\n=1+1', "'\n'=1+1"],
    // Excel in many countries cuts cells at semicolons, whatever the quotes say.
    ['Look;=1+1', "Look;'=1+1"],
    ['Look; "=1+1"', `Look; "'=1+1"`],
    ['One\n-2;;+3', "One\n'-2;;'+3"],
  ])('%j is only a text', (text, safe) => {
    expect(readCsv(csvCell(text))).toEqual([[safe]]);
  });

  it.each(['a=b', 'x - y', 'jun@halden.example', '1; 2', 'Two\nlines', 'Two\r\nlines'])(
    'leaves %j as it is',
    (text) => expect(readCsv(csvCell(text))).toEqual([[text]]),
  );

  it('keeps quotes, commas, line breaks and every letter', () => {
    const texts = ['He said "no", twice', 'Åsa Öberg', '北京', 'Приёмка', '👩‍💻', '"', ',', ''];
    expect(readCsv(texts.map(csvCell).join(','))).toEqual([texts]);
  });

  it('writes numbers plainly and nothing for nothing', () => {
    expect([csvCell(4821), csvCell(0), csvCell(null)]).toEqual(['4821', '0', '']);
  });

  it('takes no longer for a text made to be slow', () => {
    const slow = `a${'\n'.repeat(200_000)}b`;
    const started = performance.now();
    csvCell(slow);
    expect(performance.now() - started).toBeLessThan(500);
  });
});

/** A list of so many rows, which notes what is asked for. */
const listOf = (total: number, text = 'x') => {
  const asked: number[] = [];
  const read = async ({ cursor, limit }: { cursor: string | undefined; limit: number }) => {
    asked.push(limit);
    const from = Number(cursor ?? 0);
    const to = Math.min(total, from + limit);
    return {
      rows: Array.from({ length: to - from }, (_, i) => ({ n: from + i + 1, text })),
      next: to < total ? String(to) : null,
    };
  };
  return { asked, read };
};
const columns = {
  N: ({ n }: { n: number }) => n,
  Text: ({ text }: { text: string }) => text,
};

describe('a file', () => {
  it('starts with the mark for Excel and the names of the columns, also without rows', async () => {
    const { body, rows, cut } = await toCsv(columns, listOf(0).read);
    expect([...body.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(body.toString()).toBe('\uFEFFN,Text\r\n');
    expect([rows, cut]).toEqual([0, false]);
  });

  it('is read in pages', async () => {
    const { asked, read } = listOf(1200);
    const { body, rows, cut } = await toCsv(columns, read);
    expect(asked).toEqual([500, 500, 500]);
    expect([rows, cut]).toEqual([1200, false]);
    expect(readCsv(body.toString()).slice(1)).toHaveLength(1200);
  });

  it.each([
    [mostFileRows, false],
    [mostFileRows + 1, true],
  ])('with %i rows is cut: %s', async (total, expected) => {
    const { body, rows, cut } = await toCsv(columns, listOf(total).read);
    expect([rows, cut]).toEqual([mostFileRows, expected]);
    expect(readCsv(body.toString()).at(-1)).toEqual([String(mostFileRows), 'x']);
  });

  it('ends before very long texts fill the memory, and says so', async () => {
    const { asked, read } = listOf(mostFileRows, 'y'.repeat(20_000));
    const { body, rows, cut } = await toCsv(columns, read);
    expect(cut).toBe(true);
    expect(body.length).toBeLessThanOrEqual(10 * 1024 * 1024);
    expect(rows).toBeGreaterThan(500);
    expect(asked.length).toBeLessThan(4);
  });
});
