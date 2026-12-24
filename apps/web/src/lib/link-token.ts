import { Token } from '@sentineldesk/contracts';
import { useEffect, useState } from 'react';

/**
 * Email links carry their token after #, which browsers never send to a server.
 * This reads it once and removes it from the address bar and the history entry.
 */
export function takeTokenFromAddress(): string | null {
  const { hash, pathname, search } = window.location;
  if (hash.length < 2) return null;
  window.history.replaceState(null, '', pathname + search);
  const token = Token.safeParse(hash.slice(1));
  return token.success ? token.data : null;
}

/** undefined while reading, null when the link has no usable token. */
export function useLinkToken(fallback?: () => string | null): string | null | undefined {
  const [token, setToken] = useState<string | null>();

  useEffect(() => {
    // Keeps an earlier token: React may run this twice, and the second time the address is clean.
    const read = () => {
      const found = takeTokenFromAddress() ?? fallback?.() ?? null;
      setToken((earlier) => found ?? earlier ?? null);
    };
    read();
    // Opening another link in the same tab only changes the part after #.
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [fallback]);

  return token;
}
