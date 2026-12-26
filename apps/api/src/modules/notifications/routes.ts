import { notifications } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import * as service from './service';

/** Nobody can reach the notifications of someone else, whatever their role. */
const own = { organization: 'notification.own' } as const;

export const notificationRoutes: Route[] = [
  route(notifications.list, own, (c) => service.listNotifications(c, c.query)),
  route(notifications.count, own, (c) => service.countUnread(c)),
  route(notifications.read, own, (c) => service.markRead(c, c.params.id)),
  route(notifications.unread, own, (c) => service.markUnread(c, c.params.id)),
  route(notifications.archive, own, (c) => service.archive(c, c.params.id)),
  route(notifications.restore, own, (c) => service.restore(c, c.params.id)),
  route(notifications.readAll, own, (c) => service.markAllRead(c, c.body)),
];
