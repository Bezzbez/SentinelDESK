import { defineConfig } from '@playwright/test';

/** E2E_CALM=1: the same journeys for people who turned motion off. Both can run at once. */
const calm = Boolean(process.env.E2E_CALM);
/** E2E_SLOT=1 to 9: other ports and another database, for a second copy of the project. */
const slot = Number(process.env.E2E_SLOT ?? 0);
const place = slot * 10 + Number(calm);
const [webPort, apiPort] = [String(3200 + place), String(4200 + place)];
const name = `e2e${slot ? `-${slot}` : ''}${calm ? '-calm' : ''}`;
/** E2E_BROWSER=firefox or webkit: another engine. Once: `pnpm exec playwright install firefox`. */
const otherEngine = process.env.E2E_BROWSER as 'firefox' | 'webkit' | undefined;

/** Runs beside `pnpm dev`: its own ports and its own database. */
const web = `http://localhost:${webPort}`;
// The helpers need these too.
process.env.E2E_WEB = web;
process.env.E2E_DATABASE = `sentineldesk_${name.replaceAll('-', '_')}`;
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
    ...(!process.env.CI &&
      !otherEngine && {
        channel: process.env.E2E_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome'),
      }),
    ...(otherEngine && { browserName: otherEngine }),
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
