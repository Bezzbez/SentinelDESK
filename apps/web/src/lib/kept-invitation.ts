import { Email, Token } from '@sentineldesk/contracts';
import { z } from 'zod';

/** Holds an invitation while its owner signs in, in this tab only and for a short time. */
const key = 'sentineldesk.invitation';
const lifetime = 15 * 60_000;
const Kept = z.strictObject({ token: Token, email: Email, until: z.number() });

export function keepInvitation(token: string, email: string) {
  const kept: z.input<typeof Kept> = { token, email, until: Date.now() + lifetime };
  window.sessionStorage.setItem(key, JSON.stringify(kept));
}

export const forgetInvitation = () => window.sessionStorage.removeItem(key);

export function keptInvitation(): { token: string; email: string } | null {
  const stored = window.sessionStorage.getItem(key);
  if (!stored) return null;
  const kept = Kept.safeParse(parseJson(stored));
  if (kept.success && kept.data.until > Date.now()) return kept.data;
  forgetInvitation();
  return null;
}

/** Reads the token and removes it. */
export function takeKeptToken(): string | null {
  const kept = keptInvitation();
  forgetInvitation();
  return kept?.token ?? null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
