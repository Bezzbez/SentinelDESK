import { useSearchParams } from 'next/navigation';

/** Filters that live in the address, so that they survive a reload and can be shared. */
export function useAddress() {
  const params = useSearchParams();
  /** Undefined or empty takes a filter out of the address. */
  const change = (changed: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(changed))
      if (value) next.set(name, value);
      else next.delete(name);
    window.history.replaceState(
      null,
      '',
      window.location.pathname + (next.size ? `?${next}` : '') + window.location.hash,
    );
  };
  return [params, change] as const;
}
