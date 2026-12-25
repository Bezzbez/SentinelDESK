import { defineConfig } from '@playwright/test';

/** E2E_CALM=1: the same journeys for people who turned motion off. Both can run at once. */
const calm = Boolean(process.env.E2E_CALM);
const [webPort, apiPort, name] = calm ? ['3201', '4201', 'e2e-calm'] : ['3200', '4200', 'e2e'];

/** Runs beside `pnpm dev`: its own ports and its own database. */
const web = `http://localhost:${webPort}`;
// The helpers need these too.
process.env.E2E_WEB = web;
process.env.E2E_DATABASE = `sentineldesk_${name.replace('-', '_')}`;
const env = {
  API_PORT: apiPort,
  PORT: webPort,
  WEB_ORIGIN: web,
  API_ORIGIN: `http://127.0.0.1:${apiPort}`,
  NEXT_DIST_DIR: `.next-${name}`,
  E2E_DATABASE: process.env.E2E_DATABASE,
};

export default defineConfig({
  testDir: 'e2e',
  outputDir: calm ? 'test-results-calm' : 'test-results',
  timeout: 60_000,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: [
    ['list'],
    [
      'html',
      { open: 'never', outputFolder: calm ? 'playwright-report-calm' : 'playwright-report' },
    ],
  ],
  use: {
    baseURL: web,
    // A button that never comes fails here, and not at the end of the whole journey.
    actionTimeout: 15_000,
    trace: 'retain-on-failure',
    ...(calm && { contextOptions: { reducedMotion: 'reduce' as const } }),
    // A browser that is already installed, so nothing has to be downloaded. Edge ships with Windows.
    ...(!process.env.CI && {
      channel: process.env.E2E_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome'),
    }),
  },
  webServer: [
    {
      command: 'node e2e/server.mjs api',
      url: `http://127.0.0.1:${apiPort}/api/v1/me`,
      ignoreHTTPSErrors: true,
      env,
      stdout: 'pipe',
      timeout: 60_000,
    },
    { command: 'node e2e/server.mjs web', url: `${web}/sign-in`, env, timeout: 180_000 },
  ],
});
