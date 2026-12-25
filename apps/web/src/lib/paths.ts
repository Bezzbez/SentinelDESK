import type { SessionStage } from '@sentineldesk/contracts';

export const stagePath: Record<SessionStage, string> = {
  setup: '/sign-in/setup',
  code: '/sign-in/code',
  full: '/',
};
/** Where an organization opens. */
export const homePath = (slug: string) => `/o/${encodeURIComponent(slug)}`;
const inOrganization = (slug: string, page: string) => `${homePath(slug)}/${page}`;
export const projectsPath = (slug: string) => inOrganization(slug, 'projects');
export const projectPath = (slug: string, project: string) =>
  inOrganization(slug, `projects/${encodeURIComponent(project)}`);
export const tasksPath = (slug: string) => inOrganization(slug, 'tasks');
export const taskPath = (slug: string, id: string) =>
  inOrganization(slug, `tasks/${encodeURIComponent(id)}`);
export const notificationsPath = (slug: string) => inOrganization(slug, 'notifications');
export const auditPath = (slug: string) => inOrganization(slug, 'audit');
export const peoplePath = (slug: string) => inOrganization(slug, 'people');
export const teamsPath = (slug: string) => inOrganization(slug, 'people/teams');
export const platformPath = '/platform';
export const settingsPath = (slug: string) => inOrganization(slug, 'settings');
