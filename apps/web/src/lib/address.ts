/** Filters as the part of an address after the path. Only what differs from the start is in it. */
export function addressOf<Filters extends Record<string, string>>(
  filters: Filters,
  start: Filters,
): string {
  const changed = Object.entries(filters).filter(([name, value]) => value !== start[name]);
  return changed.length ? `?${new URLSearchParams(changed)}` : '';
}
