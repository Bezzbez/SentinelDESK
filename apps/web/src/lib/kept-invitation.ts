import { Email } from '@sentineldesk/contracts';
import { z } from 'zod';

/**
 * Notes that an invitation waits while its owner signs in, in this tab only and for a short time.
 * The invitation itself is in a cookie that only the API can read, so nothing here lets anyone in.
 */
const key = 'sentineldesk.invitation';
const lifetime = 15 * 60_000;
const Kept = z.strictObject({ email: Email, until: z.number() });

/** Stands in for the token of the link when the invitation is the one in the cookie. */
export const inCookie = 'cookie';

export function noteInvitation(email: string) {
  const kept: z.input<typeof Kept> = { email, until: Date.now() + lifetime };
  window.sessionStorage.setItem(key, JSON.stringify(kept));
}

export const forgetInvitation = () => window.sessionStorage.removeItem(key);

export function notedInvitation(): { email: string } | null {
  const stored = window.sessionStorage.getItem(key);
  if (!stored) return null;
  const kept = Kept.safeParse(parseJson(stored));
  if (kept.success && kept.data.until > Date.now()) return kept.data;
  forgetInvitation();
  return null;
}

/** Whether to open the one in the cookie. Removes the note. */
export function takeNote(): typeof inCookie | null {
  const noted = notedInvitation();
  forgetInvitation();
  return noted && inCookie;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
