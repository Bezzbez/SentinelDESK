/** For lists that come in pages: `next` of one page is the cursor of the following one. */
export const inPages = {
  initialPageParam: undefined as string | undefined,
  getNextPageParam: ({ next }: { next: string | null }) => next ?? undefined,
};

/** One list out of its pages. A row that moved while they were loading can be in two of them. */
export const joinPages = <Row extends { id: string } | { number: number }>(
  pages: Row[][],
): Row[] => [
  ...new Map(pages.flat().map((row) => ['number' in row ? row.number : row.id, row])).values(),
];
