import type { Route } from './core/route';
import { assessmentRoutes } from './modules/assessments/routes';
import { auditRoutes } from './modules/audit/routes';
import { authRoutes } from './modules/auth/routes';
import { findingRoutes } from './modules/findings/routes';
import { homeRoutes } from './modules/home/routes';
import { meRoutes } from './modules/me/routes';
import { notificationRoutes } from './modules/notifications/routes';
import { organizationRoutes } from './modules/organizations/routes';
import { platformRoutes } from './modules/platform/routes';
import { problemRoutes } from './modules/problems/routes';
import { projectRoutes } from './modules/projects/routes';
import { searchRoutes } from './modules/search/routes';
import { systemRoutes } from './modules/systems/routes';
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
  ...systemRoutes,
  ...assessmentRoutes,
  ...findingRoutes,
  ...homeRoutes,
  ...searchRoutes,
  ...notificationRoutes,
  ...auditRoutes,
  ...problemRoutes,
];
