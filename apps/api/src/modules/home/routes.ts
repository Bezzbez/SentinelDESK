import { home } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import { getHome } from './service';

export const homeRoutes: Route[] = [
  route(home.get, { organization: 'home.read' }, (c) => getHome(c)),
];
