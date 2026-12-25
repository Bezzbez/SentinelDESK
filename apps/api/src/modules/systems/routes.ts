import { systems } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import * as service from './service';

/** Systems belong to the whole organization, so a refusal is 403 and hides nothing. */
const manages = { organization: 'system.manage' } as const;

export const systemRoutes: Route[] = [
  route(systems.list, manages, (c) => service.listSystems(c)),
  route(systems.create, manages, (c) => service.createSystem(c, c.body)),
  route(systems.update, manages, (c) => service.updateSystem(c, c.params.id, c.body)),
];
