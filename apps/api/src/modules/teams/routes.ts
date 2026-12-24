import { teams } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import * as service from './service';

const manageTeams = { organization: 'team.manage' } as const;

export const teamRoutes: Route[] = [
  route(teams.list, { organization: 'team.list' }, (c) => service.listTeams(c)),
  route(teams.create, manageTeams, (c) => service.createTeam(c, c.body)),
  route(teams.rename, manageTeams, (c) => service.renameTeam(c, c.params.id, c.body)),
  route(teams.changeMembers, manageTeams, (c) => service.changeMembers(c, c.params.id, c.body)),
  route(teams.remove, manageTeams, (c) => service.deleteTeam(c, c.params.id)),
];
