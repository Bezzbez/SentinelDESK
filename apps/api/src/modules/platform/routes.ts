import { platform } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import * as service from './service';

export const platformRoutes: Route[] = [
  route(platform.organizations, 'platform', (c) => service.listOrganizations(c, c.query)),
  route(platform.createOrganization, 'platform', (c) => service.createOrganization(c, c.body)),
  route(platform.inviteFirstAdmin, 'platform', (c) =>
    service.inviteFirstAdmin(c, c.params.id, c.body.email),
  ),
  route(platform.suspend, 'platform', (c) => service.setStatus(c, c.params.id, 'suspended')),
  route(platform.restore, 'platform', (c) => service.setStatus(c, c.params.id, 'active')),
];
