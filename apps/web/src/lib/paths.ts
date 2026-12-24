import type { SessionStage } from '@sentineldesk/contracts';

export const stagePath: Record<SessionStage, string> = {
  setup: '/sign-in/setup',
  code: '/sign-in/code',
  full: '/',
};
const inOrganization = (slug: string, page: string) => `/o/${encodeURIComponent(slug)}/${page}`;
/** Where an organization opens. */
export const projectsPath = (slug: string) => inOrganization(slug, 'projects');
export const projectPath = (slug: string, project: string) =>
  inOrganization(slug, `projects/${encodeURIComponent(project)}`);
export const tasksPath = (slug: string) => inOrganization(slug, 'tasks');
export const taskPath = (slug: string, id: string) =>
  inOrganization(slug, `tasks/${encodeURIComponent(id)}`);
export const peoplePath = (slug: string) => inOrganization(slug, 'people');
export const teamsPath = (slug: string) => inOrganization(slug, 'people/teams');
export const platformPath = '/platform';
export const settingsPath = (slug: string) => inOrganization(slug, 'settings');
