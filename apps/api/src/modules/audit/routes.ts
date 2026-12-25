import { audit } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import { listEvents } from './service';

export const auditRoutes: Route[] = [
  route(audit.list, { organization: 'audit.read' }, (c) => listEvents(c, c.query)),
];
