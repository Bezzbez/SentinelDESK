/**
 * Comments that someone typed and did not send, for when they come back to the task. They can
 * describe security holes, so they are only in the memory of this tab: never in the browser's
 * storage, a log or a report. A full page load forgets them, so the browser asks before one.
 * Nothing is ever written here on the web server, which all people share.
 */
export interface Draft {
  text: string;
  /** What was saved when the person began, and its version. Later changes must not be lost. */
  saved: string;
  version: number;
}

const drafts = new Map<string, Draft>();
const forms = new Set<(place: string) => void>();
let person: string | undefined;

const askFirst = (event: BeforeUnloadEvent) => event.preventDefault();
function settle() {
  // Only while there is something to lose: browsers keep pages without this one ready for "Back".
  if (drafts.size) window.addEventListener('beforeunload', askFirst);
  else window.removeEventListener('beforeunload', askFirst);
}

/** A membership is one person in one organization, so nobody finds the draft of someone else. */
export const draftPlace = (membershipId: string, taskId: string, commentId = 'new') =>
  `${membershipId}/${taskId}/${commentId}`;

export const draftAt = (place: string) => drafts.get(place);
export const hasDrafts = () => drafts.size > 0;

export function keepDraft(place: string, draft: Draft) {
  if (draft.text.trim() === draft.saved) drafts.delete(place);
  else drafts.set(place, draft);
  settle();
}

/** It was sent or given up. What was typed after `sent` was on its way stays. */
export function dropDraft(place: string, sent?: string) {
  const now = drafts.get(place);
  if (sent !== undefined && now && now.text.trim() !== sent) return;
  drafts.delete(place);
  settle();
  forms.forEach((tell) => tell(place));
}

/** The form that shows a draft may not be the one that sent it: the person left and came back. */
export function onDropped(place: string, then: () => void) {
  const tell = (dropped: string) => {
    if (dropped === place) then();
  };
  forms.add(tell);
  return () => void forms.delete(tell);
}

/** All of them, or those of one membership. */
export function forgetDrafts(membershipId?: string) {
  for (const place of drafts.keys())
    if (!membershipId || place.startsWith(`${membershipId}/`)) drafts.delete(place);
  settle();
}

/** Somebody else can sign in in another tab while this one stays open. */
export function draftsBelongTo(userId: string) {
  if (person && person !== userId) forgetDrafts();
  person = userId;
}
