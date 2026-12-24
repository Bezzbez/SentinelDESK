import { defineConfig } from '@playwright/test';

/** Runs beside `pnpm dev`: its own ports and its own database. */
const web = 'http://localhost:3200';
const env = {
  API_PORT: '4200',
  PORT: '3200',
  WEB_ORIGIN: web,
  API_ORIGIN: 'http://127.0.0.1:4200',
  NEXT_DIST_DIR: '.next-e2e',
};

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: web,
    trace: 'retain-on-failure',
    // A browser that is already installed, so nothing has to be downloaded. Edge ships with Windows.
    ...(!process.env.CI && {
      channel: process.env.E2E_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome'),
    }),
  },
  webServer: [
    {
      command: 'node e2e/server.mjs api',
      url: 'http://127.0.0.1:4200/api/v1/me',
      ignoreHTTPSErrors: true,
      env,
      stdout: 'pipe',
      timeout: 60_000,
    },
    { command: 'node e2e/server.mjs web', url: `${web}/sign-in`, env, timeout: 180_000 },
  ],
});
