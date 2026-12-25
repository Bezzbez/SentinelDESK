import { z } from 'zod';
import { Id, Next, Paging, Slug, Timestamp } from './common';
import { endpoint } from './endpoint';
import { Task } from './work';

const Org = z.strictObject({ org: Slug });

/** A task is due soon from this many days before its end date, until it is late. */
export const dueSoonDays = 2;

export const NotificationKind = z.enum(['assigned', 'comment', 'due_soon', 'late']);
export type NotificationKind = z.infer<typeof NotificationKind>;

export const Notification = z.strictObject({
  id: Id,
  kind: NotificationKind,
  at: Timestamp,
  read: z.boolean(),
  /** Who assigned the task or wrote the comment. Null for reminders. */
  actor: z.string().nullable(),
  /** The task as it is now. */
  task: Task,
});
export type Notification = z.infer<typeof Notification>;

/** Always the caller's own. A notification about a task they can no longer see is left out. */
export const notifications = {
  /** Newest first. */
  list: endpoint({
    method: 'GET',
    path: '/orgs/:org/notifications',
    params: Org,
    query: z.strictObject({ unread: z.stringbool().optional(), ...Paging }),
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
    params: z.strictObject({ org: Slug, id: Id }),
  }),
  /** Up to and including the newest one on the screen, so that later ones stay unread. */
  readAll: endpoint({
    method: 'POST',
    path: '/orgs/:org/notifications/read',
    params: Org,
    body: z.strictObject({ upTo: Id }),
  }),
};
