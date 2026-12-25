import { vi } from 'vitest';

/** An answer with a file, as the API sends it. */
export const file =
  (name: string, rows: number, cut = false) =>
  () =>
    new Response('sample', {
      headers: {
        'Content-Disposition': `attachment; filename="${name}"`,
        'X-Row-Count': String(rows),
        ...(cut && { 'X-Rows-Left-Out': 'yes' }),
      },
    });

/** jsdom cannot download. This notes the names of the files it is asked to keep. */
export function catchDownloads() {
  const names: string[] = [];
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:sample', revokeObjectURL: () => undefined }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    names.push(this.download);
  });
  return names;
}
