/**
 * Notes that an invitation waits while its owner signs in, in this tab only and for a short time.
 * The invitation itself is in a cookie that only the API can read. Here is nothing but a time.
 */
const key = 'sentineldesk.invitation';
const lifetime = 15 * 60_000;

/** Stands in for the token of the link when the invitation is the one in the cookie. */
export const inCookie = 'cookie';

export const noteInvitation = () =>
  window.sessionStorage.setItem(key, String(Date.now() + lifetime));
export const forgetInvitation = () => window.sessionStorage.removeItem(key);

export function invitationWaits(): boolean {
  if (Number(window.sessionStorage.getItem(key)) > Date.now()) return true;
  forgetInvitation();
  return false;
}

/** Whether to open the one in the cookie. Removes the note. */
export function takeNote(): typeof inCookie | null {
  const waits = invitationWaits();
  forgetInvitation();
  return waits ? inCookie : null;
}
