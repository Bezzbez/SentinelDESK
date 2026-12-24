import type { SessionStage } from '@sentineldesk/contracts';

export const stagePath: Record<SessionStage, string> = {
  setup: '/sign-in/setup',
  code: '/sign-in/code',
  full: '/',
};
export const peoplePath = (slug: string) => `/o/${encodeURIComponent(slug)}/people`;
export const platformPath = '/platform';
export const settingsPath = (slug: string) => `/o/${encodeURIComponent(slug)}/settings`;
