import { projects } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import * as service from './service';

/** The service asks for the real permission, after checking that the caller sees the project. */
const seeing = { organization: 'project.read' } as const;

export const projectRoutes: Route[] = [
  route(projects.list, seeing, (c) => service.listProjects(c, c.query)),
  route(projects.create, { organization: 'project.create' }, (c) =>
    service.createProject(c, c.body),
  ),
  route(projects.get, seeing, (c) => service.getProject(c, c.params.project)),
  route(projects.update, seeing, (c) => service.updateProject(c, c.params.project, c.body)),
  route(projects.changeAccess, seeing, (c) => service.changeAccess(c, c.params.project, c.body)),
  route(projects.changeStatus, seeing, (c) => service.changeStatus(c, c.params.project, c.body)),
];
