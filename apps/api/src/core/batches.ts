/** Each batch is saved on its own, so that a large amount is never lost to the time limit. */
export async function untilDone(
  oneBatch: () => Promise<number>,
  size: number,
  signal?: AbortSignal,
): Promise<number> {
  let total = 0;
  while (!signal?.aborted) {
    const count = await oneBatch();
    total += count;
    // Fewer can also mean that another process is doing the rest. The next run looks again.
    if (count < size) break;
  }
  return total;
}
