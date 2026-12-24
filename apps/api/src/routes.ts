import type { Route } from './core/route';
import { authRoutes } from './modules/auth/routes';
import { meRoutes } from './modules/me/routes';
import { organizationRoutes } from './modules/organizations/routes';
import { platformRoutes } from './modules/platform/routes';
import { projectRoutes } from './modules/projects/routes';
import { taskRoutes } from './modules/tasks/routes';
import { teamRoutes } from './modules/teams/routes';

/** Every route the API has. The isolation tests read this list. */
export const routes: Route[] = [
  ...authRoutes,
  ...meRoutes,
  ...organizationRoutes,
  ...platformRoutes,
  ...teamRoutes,
  ...projectRoutes,
  ...taskRoutes,
];
