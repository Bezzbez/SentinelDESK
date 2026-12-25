import { search } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import { findEverything } from './service';

export const searchRoutes: Route[] = [
  route(search.everything, { organization: 'search.use' }, (c) => findEverything(c, c.query.text)),
];
