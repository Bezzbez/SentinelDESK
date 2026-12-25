/** Reads a file the way a spreadsheet does: RFC 4180, with the mark at the start left out. */
export function readCsv(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const body = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (body[i + 1] === '"') cell += body[++i]!;
      else quoted = false;
    } else if (c === '"') {
      if (cell) throw new Error('A quote in the middle of a cell.');
      quoted = true;
    } else if (c === ',') {
      rows.at(-1)!.push(cell);
      cell = '';
    } else if (c === '\r' && body[i + 1] === '\n') {
      rows.at(-1)!.push(cell);
      cell = '';
      rows.push([]);
      i++;
    } else cell += c;
  }
  if (quoted) throw new Error('A quote is never closed.');
  if (cell || rows.at(-1)!.length || rows.length === 1) rows.at(-1)!.push(cell);
  else rows.pop();
  return rows;
}
