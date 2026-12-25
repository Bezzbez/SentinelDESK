import { audit } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import { exportEvents } from './export';
import { listEvents } from './service';

export const auditRoutes: Route[] = [
  route(audit.list, { organization: 'audit.read' }, (c) => listEvents(c, c.query)),
  route(audit.export, { organization: 'audit.export' }, (c) => exportEvents(c, c.query)),
];
