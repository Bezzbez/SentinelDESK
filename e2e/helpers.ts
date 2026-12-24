import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import { expect, type Page, type TestInfo } from '@playwright/test';

export const password = 'copper lantern over quiet water';

function base32(text: string): Buffer {
  const bits = [...text]
    .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'))
    .join('');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
}

/** A stand-in for an authenticator app. Each code works once, so it never gives the same step twice. */
export class Authenticator {
  private last = 0;
  constructor(private readonly secret: string) {}

  async code(): Promise<string> {
    const now = () => Math.floor(Date.now() / 30_000);
    const step = Math.max(now(), this.last + 1);
    // The API accepts one step ahead, so waiting is rarely needed.
    while (step > now() + 1) await new Promise((r) => setTimeout(r, 500));
    this.last = step;
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step));
    const hash = createHmac('sha1', base32(this.secret)).update(counter).digest();
    const at = hash.at(-1)! & 15;
    return String((hash.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, '0');
  }
}

/** Reads the link in the newest email to this person from the local test mailbox. */
export async function linkFor(email: string): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const found = (await (
      await fetch(`http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
    ).json()) as { messages: { ID: string }[] };
    if (found.messages[0]) {
      const mail = (await (
        await fetch(`http://localhost:8025/api/v1/message/${found.messages[0].ID}`)
      ).json()) as { Text: string };
      const link = /http:\S+#[\w-]{43}/.exec(mail.Text)?.[0];
      if (link) return link;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`No link arrived for ${email}`);
}

/** Runs the real command against the browser tests' database. */
export function createPlatformAdmin(name: string, email: string): string {
  if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
  const onTestDatabase = (url: string) =>
    Object.assign(new URL(url), { pathname: '/sentineldesk_e2e' }).toString();
  const output = execFileSync(
    process.execPath,
    ['--import', 'tsx', 'src/cli/create-admin.ts', name, email],
    {
      cwd: 'apps/api',
      env: {
        ...process.env,
        DATABASE_URL: onTestDatabase(process.env.DATABASE_URL!),
        DATABASE_OWNER_URL: onTestDatabase(process.env.DATABASE_OWNER_URL!),
        WEB_ORIGIN: 'http://localhost:3200',
      },
      encoding: 'utf8',
    },
  );
  return /http:\S+#[\w-]{43}/.exec(output)![0];
}

export async function signIn(page: Page, email: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** Adds the authenticator app from the key on the screen and saves the recovery codes. */
export async function setUp(page: Page): Promise<Authenticator> {
  await expect(page.getByRole('heading', { name: 'Add an authenticator app' })).toBeVisible();
  const app = new Authenticator(
    (await page.locator('code').first().innerText()).replace(/\s/g, ''),
  );
  await page.getByLabel('6-digit code').fill(await app.code());
  await page.getByRole('button', { name: 'Confirm the app' }).click();
  await expect(page.getByRole('heading', { name: 'Save your recovery codes' })).toBeVisible();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Open your workspace' }).click();
  return app;
}

export async function enterCode(page: Page, app: Authenticator) {
  await page.getByLabel('6-digit code').fill(await app.code());
  await page.getByRole('button', { name: 'Finish signing in' }).click();
}

/** Any error in the browser console fails the test, including blocked scripts and styles. */
export function watch(page: Page, problems: string[]) {
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('console', (message) => {
    // The browser itself logs refused requests, which some steps cause on purpose.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource'))
      problems.push(message.text());
  });
}

/** docs/design-system.md, "Widths to support". Keeps a picture of each for people to look at. */
export async function checkLayout(page: Page, name: string, info: TestInfo) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [1200, 800],
    [860, 1100],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(extra, `${name} at ${width} px scrolls sideways`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath(`${name}-${width}.png`) });
  }
  await page.setViewportSize({ width: 1366, height: 768 });
}
