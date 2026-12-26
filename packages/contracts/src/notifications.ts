import { z } from 'zod';
import { Id, Next, Paging, Slug, Timestamp } from './common';
import { endpoint } from './endpoint';
import { Finding } from './findings';
import { Task } from './work';

const Org = z.strictObject({ org: Slug });
const One = z.strictObject({ org: Slug, id: Id });

/** A task is due soon from this many days before its end date, until it is late. */
export const dueSoonDays = 2;
/** The same for a finding and its due date. A day more, because a fix also waits for its retest. */
export const findingDueSoonDays = 3;

export const NotificationKind = z.enum([
  'assigned',
  'comment',
  'due_soon',
  'late',
  // About findings:
  'finding_assigned',
  'retest_wanted',
  'retest_failed',
  'finding_closed',
  'finding_reopened',
  'finding_due_soon',
  'finding_overdue',
  'confirmation_wanted',
  'fix_sent_back',
]);
export type NotificationKind = z.infer<typeof NotificationKind>;

export const Notification = z.strictObject({
  id: Id,
  kind: NotificationKind,
  at: Timestamp,
  read: z.boolean(),
  /** Put away by its reader. Always read too. */
  archived: z.boolean(),
  /** Who caused it. Null for reminders. */
  actor: z.string().nullable(),
  /** What it is about, as it is now. One of these two is always there. */
  task: Task.nullable(),
  finding: Finding.nullable(),
});
export type Notification = z.infer<typeof Notification>;

/** Always the caller's own. One about a task or finding they can no longer see is left out. */
export const notifications = {
  /** Newest first. Without `archived`, those that were put away are left out. */
  list: endpoint({
    method: 'GET',
    path: '/orgs/:org/notifications',
    params: Org,
    query: z.strictObject({
      unread: z.stringbool().optional(),
      archived: z.stringbool().optional(),
      ...Paging,
    }),
    response: z.strictObject({ notifications: z.array(Notification), next: Next }),
  }),
  /** Small, because the web app asks for it every minute, also when nobody is there. */
  count: endpoint({
    method: 'GET',
    path: '/orgs/:org/notifications/unread',
    params: Org,
    response: z.strictObject({
      unread: z.int(),
      /** The newest unread one. An open list compares it with its own to notice new ones. */
      newest: Notification.pick({ id: true, at: true }).nullable(),
    }),
    background: true,
  }),
  read: endpoint({
    method: 'POST',
    path: '/orgs/:org/notifications/:id/read',
    params: One,
  }),
  /** Also takes it back when it was put away. */
  unread: endpoint({
    method: 'POST',
    path: '/orgs/:org/notifications/:id/unread',
    params: One,
  }),
  /** Marks it read as well. */
  archive: endpoint({
    method: 'POST',
    path: '/orgs/:org/notifications/:id/archive',
    params: One,
  }),
  /** Takes it back into the list. It stays read. */
  restore: endpoint({
    method: 'POST',
    path: '/orgs/:org/notifications/:id/restore',
    params: One,
  }),
  /** Up to and including the newest one on the screen, so that later ones stay unread. */
  readAll: endpoint({
    method: 'POST',
    path: '/orgs/:org/notifications/read',
    params: Org,
    body: z.strictObject({ upTo: Id }),
  }),
};
