import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { expect, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test';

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

/**
 * Reads the link in the newest email to this person from the local test mailbox. With `to`, such
 * as "confirm", it waits until the newest one leads to that page.
 */
export async function linkFor(email: string, to = ''): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const found = (await (
      await fetch(`http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
    ).json()) as { messages: { ID: string }[] };
    if (found.messages[0]) {
      const mail = (await (
        await fetch(`http://localhost:8025/api/v1/message/${found.messages[0].ID}`)
      ).json()) as { Text: string };
      const link = /http:\S+#[\w-]{43}/.exec(mail.Text)?.[0];
      if (link?.includes(`/${to}`)) return link;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`No link arrived for ${email}`);
}

const onTestDatabase = (url: string) =>
  Object.assign(new URL(url), { pathname: `/${process.env.E2E_DATABASE}` }).toString();

/**
 * All people of all tests share one network address, and together they sign in and open invitations
 * more often than one address may. So each test starts its own count. The limits themselves stay on.
 */
const forgetEarlierTests = () =>
  changeDatabase("delete from rate_limit where key like 'tokenIp:%' or key like 'signInIp:%'");

/** For what no page can do, such as moving something into the past. Runs as the tables' owner. */
export async function changeDatabase(sql: string, values: unknown[] = []) {
  if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
  const { Client } = createRequire(resolve('apps/api/package.json'))('pg') as typeof import('pg');
  const db = new Client({ connectionString: onTestDatabase(process.env.DATABASE_OWNER_URL!) });
  await db.connect();
  await db.query(sql, values);
  await db.end();
}

/** Runs the real command against the browser tests' database. */
export function createPlatformAdmin(name: string, email: string): string {
  if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
  const output = execFileSync(
    process.execPath,
    ['--import', 'tsx', 'src/cli/create-admin.ts', name, email],
    {
      cwd: 'apps/api',
      env: {
        ...process.env,
        DATABASE_URL: onTestDatabase(process.env.DATABASE_URL!),
        DATABASE_OWNER_URL: onTestDatabase(process.env.DATABASE_OWNER_URL!),
        WEB_ORIGIN: process.env.E2E_WEB,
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
  // Work pages stay light: docs/milestones/5.
  heavyCodeIn(page, (script) => problems.push(`${script} brings 3D or scrolling code`));
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('console', (message) => {
    // The browser itself logs refused requests, which some steps cause on purpose.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource'))
      problems.push(message.text());
  });
}

/** People of one test. Everyone has their own browser window, and `problems` collects every error. */
export function createPeople(browser: Browser, organization: string) {
  const problems: string[] = [];
  const open = async (path: string): Promise<Page> => {
    const page = await (await browser.newContext()).newPage();
    watch(page, problems);
    await page.goto(path);
    return page;
  };

  /** From the invitation email to the first page of the organization. */
  const join = async (email: string, name: string) => {
    const page = await open(await linkFor(email));
    await expect(page.getByRole('heading', { name: `Join ${organization}` })).toBeVisible();
    expect(page.url(), 'the token leaves the address bar').not.toContain('#');
    await page.getByLabel('Your name').fill(name);
    await page.getByLabel('Choose a password').fill(password);
    await page.getByRole('button', { name: 'Create your account' }).click();
    await expect(page).toHaveURL(/sign-in/);
    await signIn(page, email);
    const app = await setUp(page);
    await expect(page).toHaveURL(/\/o\/[\w-]+$/);
    return { page, app };
  };

  /** A platform admin who has set everything up and created the organization. */
  const createOrganization = async (platformAdmin: string, slug: string, firstAdmin: string) => {
    await forgetEarlierTests();
    const page = await open(createPlatformAdmin('Pat Platform', platformAdmin));
    await page.getByLabel('New password').fill(password);
    await page.getByRole('button', { name: 'Save the new password' }).click();
    await signIn(page, platformAdmin);
    await setUp(page);
    await expect(page.getByRole('heading', { name: 'Organizations', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'New organization' }).first().click();
    await page.getByLabel('Name', { exact: true }).fill(organization);
    await page.getByRole('dialog').getByLabel('Address').fill(slug);
    await page.getByLabel("First admin's email").fill(firstAdmin);
    await page.getByRole('button', { name: 'Create and invite' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    return page;
  };

  return { problems, open, join, createOrganization };
}

/** Keeps a button pressed until it is full, for steps that take something away. */
export async function holdDown(button: Locator) {
  await button.click({ delay: 1_300 });
}

/** Starts on the People page. */
export async function invite(page: Page, email: string, role: RegExp) {
  await page
    .getByRole('button', { name: /^Invite/ })
    .first()
    .click();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('radio', { name: role }).check();
  await page.getByRole('button', { name: 'Send the invitation' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(email).first()).toBeVisible();
}

/** docs/design-system.md, "Widths to support". Keeps a picture of each for people to look at. */
export async function checkLayout(page: Page, name: string, info: TestInfo) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [1200, 800],
    [1110, 800],
    [980, 800],
    [862, 1100],
    [860, 1100],
    [700, 1000],
    [390, 844],
    [320, 700],
  ] as const) {
    await page.setViewportSize({ width, height });
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(extra, `${name} at ${width} px scrolls sideways`).toBeLessThanOrEqual(0);
    const cut = await page.evaluate(() =>
      [...document.querySelectorAll('table')]
        .filter((table) => table.offsetWidth > table.parentElement!.clientWidth)
        .map((table) => table.getAttribute('aria-label')),
    );
    expect(cut, `${name} at ${width} px has a table that is cut off`).toEqual([]);
    await page.screenshot({ path: info.outputPath(`${name}-${width}.png`) });
  }
  await page.setViewportSize({ width: 1366, height: 768 });
}

/** Text that cannot be read to its end on a small phone, for someone who needs letters twice as large. */
export async function cutTextOf(page: Page, width = 320) {
  await page.setViewportSize({ width, height: 700 });
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  const cut = await page.evaluate(() => {
    const clips = (element: Element) => /hidden|clip/.test(getComputedStyle(element).overflowX);
    const scrolls = (element: Element) => /auto|scroll/.test(getComputedStyle(element).overflowX);
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    while (texts.nextNode()) {
      const text = texts.currentNode;
      if (!text.textContent!.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const { right, width } = range.getBoundingClientRect();
      let edge = innerWidth;
      let box = text.parentElement;
      // Text for screen readers only is in a box of one pixel. A table may scroll by itself, and a name may end in dots.
      const inFull = (at: Element) =>
        scrolls(at) ||
        at.clientWidth <= 1 ||
        getComputedStyle(at).textOverflow === 'ellipsis' ||
        // Only for screen readers, until it has the focus.
        getComputedStyle(at).clipPath !== 'none';
      while (box && !inFull(box)) {
        if (clips(box)) edge = Math.min(edge, box.getBoundingClientRect().right);
        box = box.parentElement;
      }
      if (!box && width && right > edge + 1) found.push(text.textContent!.trim().slice(0, 40));
    }
    return found;
  });
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await page.evaluate(() => (document.documentElement.style.fontSize = ''));
  return extra > 0 ? [`scrolls sideways by ${extra} px`, ...cut] : cut;
}

/** Words that survive in the built files of three.js, GSAP and Lenis. */
export const heavy = /WebGLRenderer|ScrollTrigger|lenis-smooth|_gsap/;

/** Notes every script a page loads that contains one of them. Work pages must have none. */
export function heavyCodeIn(page: Page, onFound: (script: string) => void) {
  page.on('response', (response) => {
    if (!response.url().endsWith('.js')) return;
    void response.text().then(
      (text) => heavy.test(text) && onFound(new URL(response.url()).pathname),
      () => {},
    );
  });
}
