import { expect, test, type Page } from '@playwright/test';
import { createPeople, enterCode, signIn } from './helpers';

const tag = `care-${Date.now().toString(36)}`;
const mail = (who: string) => `${who}-${tag}@halden.example`;
const home = `/o/${tag}`;
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

/** docs/audit: BUG-03, BUG-06, PER-01, A11Y-01, A11Y-04 and ARC-01. */
test('work is not lost, and signing in leads back to the page someone wanted', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const { problems, join, createOrganization } = createPeople(browser, 'Halden Care');
  await createOrganization(mail('pat'), tag, mail('mara'));
  const { page: mara, app } = await join(mail('mara'), 'Mara Lindqvist');
  await mara.setViewportSize({ width: 1366, height: 768 });

  await test.step('typed text survives a stray click and the end of the session', async () => {
    await mara.goto(`${home}/findings/assessments`);
    await press(mara, 'New assessment');
    const scope = mara.getByRole('textbox', { name: 'Scope' });
    await scope.fill('Only the staging copy.');
    await mara.mouse.click(5, 5);
    await expect(scope).toHaveValue('Only the staging copy.');
    await mara.keyboard.press('Escape');
    await press(mara, 'Go on writing');
    await mara.getByLabel('Name', { exact: true }).fill('Winter test');
    await mara.getByLabel('End date').fill('2099-01-01');

    await mara.context().clearCookies();
    await press(mara, 'Save the draft');
    await expect(mara.getByRole('alertdialog', { name: 'You were signed out' })).toBeVisible();
    await press(mara, 'I have signed in');
    await expect(mara.getByText('You are not signed in yet.')).toBeVisible();
    const [door] = await Promise.all([
      mara.context().waitForEvent('page'),
      mara.getByRole('link', { name: 'Sign in in a new tab' }).click(),
    ]);
    await signIn(door, mail('mara'));
    await enterCode(door, app);
    await expect(door).toHaveURL(new RegExp(`${home}$`));
    await door.close();
    await press(mara, 'I have signed in');
    await expect(mara.getByRole('alertdialog')).toHaveCount(0);
    await expect(scope).toHaveValue('Only the staging copy.');
    await press(mara, 'Save the draft');
    await expect(mara.getByRole('heading', { level: 1, name: 'Winter test' })).toBeVisible();
  });

  await test.step('a link opens after signing in', async () => {
    const wanted = new URL(mara.url()).pathname;
    await mara.context().clearCookies();
    await mara.goto(wanted);
    await expect(mara.getByText('Sign in to open that page.')).toBeVisible();
    await signIn(mara, mail('mara'));
    await enterCode(mara, app);
    await expect(mara).toHaveURL(new RegExp(`${wanted}$`));
    await expect(mara.getByRole('heading', { level: 1, name: 'Winter test' })).toBeVisible();
  });

  await test.step('a page asks for its data without waiting for the animation', async () => {
    await mara.goto(home);
    await expect(mara.getByRole('heading', { level: 1 })).toBeVisible();
    await mara.waitForLoadState('networkidle');
    const waits: number[] = [];
    for (const name of ['Tasks', 'People', 'Projects']) {
      waits.push(
        await mara.evaluate(async (place) => {
          const link = [...document.querySelectorAll<HTMLElement>('nav a')].find(
            (a) => a.textContent === place && a.offsetWidth,
          )!;
          const clicked = performance.now();
          link.click();
          await new Promise((resolve) => setTimeout(resolve, 900));
          const asked = performance
            .getEntriesByType('resource')
            .filter(
              ({ name: url, startTime }) => url.includes('/api/v1/orgs/') && startTime > clicked,
            );
          return Math.min(...asked.map(({ startTime }) => startTime)) - clicked;
        }, name),
      );
    }
    test.info().annotations.push({
      type: 'first request after a click, ms',
      description: waits.map(Math.round).join(', '),
    });
    // Best of three, because a busy computer can hold up any one of them.
    expect(Math.min(...waits)).toBeLessThan(200);
  });

  await test.step('high contrast shows where you are, and large text fits', async () => {
    await mara.emulateMedia({ forcedColors: 'active' });
    const here = mara.getByRole('link', { name: 'Projects', exact: true }).first();
    await expect(here).toHaveCSS('outline-style', 'solid');
    await mara.emulateMedia({ forcedColors: 'none' });
    await mara.goto(`${home}/people`);
    await expect(mara.getByRole('table')).toBeVisible();
    await mara.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    const cut = await mara
      .getByRole('table')
      .evaluate((table: HTMLElement) => table.offsetWidth - table.parentElement!.clientWidth);
    expect(cut).toBeLessThanOrEqual(0);
  });
  expect(problems).toEqual([]);

  await test.step('a broken page leaves the navigation, and tells us without private words', async () => {
    // Without the watcher, because this one breaks on purpose.
    const page = await mara.context().newPage();
    await page.goto(home);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // Times appear once the page's own code runs. Before that, this page would break and not the next.
    await expect(page.locator('time').filter({ visible: true }).first()).toBeVisible();
    const told = page.waitForRequest((request) => request.url().endsWith('/api/v1/problems'));
    await page.evaluate(() => {
      Object.assign(Intl, {
        DateTimeFormat: class {
          constructor() {
            throw new TypeError('Halden Care');
          }
        },
      });
    });
    await page.getByRole('link', { name: 'Audit trail' }).first().click();
    await expect(page.getByRole('heading', { name: 'This page stopped working' })).toBeVisible();
    const report = (await told).postData()!;
    expect(report).toContain('"kind":"TypeError"');
    expect(report).toContain('"page":"/o/:/audit"');
    expect(report).not.toContain('Halden');
    expect(report).not.toContain(tag);
    await page.getByRole('link', { name: 'Tasks', exact: true }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
    await page.close();
  });
});
