import { chromium, expect, test, type Page, type Request } from '@playwright/test';
import { createPeople } from './helpers';

const tag = `reach-${Date.now().toString(36)}`;
const mail = (who: string) => `${who}-${tag}@halden.example`;
const home = `/o/${tag}`;
const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
/** Only where screen readers find it too, which an open dialog can prevent. */
const message = (page: Page) =>
  page.locator(
    '[aria-live="assertive"]:not([aria-hidden="true"] *) > p:has-text("This page stays open")',
  );

/** What Next asks the web server for on the way to a page. The API does not count. */
const isPage = (request: Request) => 'rsc' in request.headers();

/** docs/audit/third: B5. */
test('without a connection the app stays, and goes on when the connection is back', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const { join, createOrganization } = createPeople(browser, 'Halden Reach');
  await createOrganization(mail('pat'), tag, mail('mara'));
  const { page: mara } = await join(mail('mara'), 'Mara Lindqvist');
  await mara.setViewportSize({ width: 1366, height: 768 });
  const context = mara.context();
  const menu = mara.getByRole('navigation', { name: 'Main' });
  const go = (name: string) => menu.getByRole('link', { name, exact: true }).click();
  /** Still there as long as nothing loaded the whole page again. */
  const mark = () => mara.evaluate(() => Object.assign(window, { sameApp: true }));
  const sameApp = () => mara.evaluate(() => 'sameApp' in window);

  await test.step('a click offline keeps the page and what was typed', async () => {
    await mara.goto(`${home}/projects`);
    await expect(title(mara, 'Projects')).toBeVisible();
    await mark();
    await expect(message(mara)).toHaveCount(0);
    await context.setOffline(true);
    await expect(message(mara)).toContainText('You are offline.');
    await go('People');
    await mara.waitForTimeout(1_500);
    await expect(title(mara, 'Projects')).toBeVisible();
    expect(await sameApp()).toBe(true);
  });

  await test.step('the page opens by itself when the connection is back', async () => {
    await context.setOffline(false);
    await expect(title(mara, 'People')).toBeVisible();
    await expect(message(mara)).toHaveCount(0);
    await go('Tasks');
    await expect(title(mara, 'Tasks')).toBeVisible();
    expect(await sameApp()).toBe(true);
  });

  await test.step('Back and Forward stay in the app', async () => {
    await context.setOffline(true);
    await mara.goBack();
    await expect(title(mara, 'People')).toBeVisible();
    await mara.goForward();
    await expect(title(mara, 'Tasks')).toBeVisible();
    expect(await sameApp()).toBe(true);
    await context.setOffline(false);
    await expect(message(mara)).toHaveCount(0);
  });

  await test.step('a change is sent once, and the message shows over a dialog', async () => {
    await mara.goto(`${home}/projects`);
    await mara
      .getByRole('button', { name: /^New project|^Create/ })
      .first()
      .click();
    const dialog = mara.getByRole('dialog');
    await dialog.getByLabel('Name', { exact: true }).fill('Customer portal');
    let sent = 0;
    mara.on('request', (request) => {
      if (request.method() === 'POST') sent++;
    });
    await context.setOffline(true);
    await expect(message(mara)).toBeVisible();
    await dialog.locator('button[type="submit"]').click();
    await expect(dialog.getByText("We can't reach SentinelDesk.")).toBeVisible();
    expect(sent).toBe(1);
    await context.setOffline(false);
    await expect(message(mara)).toHaveCount(0);
    await mara.waitForTimeout(1_500);
    expect(sent, 'nothing is sent again by itself').toBe(1);
    await expect(dialog.getByLabel('Name', { exact: true })).toHaveValue('Customer portal');
    await dialog.locator('button[type="submit"]').click();
    await expect(title(mara, 'Customer portal')).toBeVisible();
    expect(sent).toBe(2);
  });

  await test.step('the server is out of reach while the browser says online', async () => {
    await mara.goto(home);
    await expect(mara.getByRole('heading', { level: 1 })).toBeVisible();
    await mark();
    const noPages = (url: URL) => !url.pathname.startsWith('/api/');
    await mara.route(noPages, (route) =>
      isPage(route.request()) ? route.abort('connectionrefused') : route.continue(),
    );
    // The search opens a page without a link.
    await mara.keyboard.press('Control+K');
    await mara.getByRole('combobox', { name: 'Search the organization' }).fill('Customer');
    await expect(mara.getByRole('option').first()).toBeVisible();
    await mara.keyboard.press('Enter');
    await expect(message(mara)).toContainText("We can't reach SentinelDesk.");
    expect(await mara.evaluate(() => navigator.onLine)).toBe(true);
    await mara.waitForTimeout(1_500);
    await expect(mara).toHaveURL(new RegExp(`${home}$`));
    expect(await sameApp()).toBe(true);

    await mara.unroute(noPages);
    await expect(title(mara, 'Customer portal')).toBeVisible();
    await expect(message(mara)).toHaveCount(0);
    expect(await sameApp()).toBe(true);
  });
});

/** docs/audit/third: X2. The font size of the browser itself, because breakpoints follow only that. */
test('with letters twice as large nothing crosses its card, and the bars stay low', async ({
  browser: usual,
}) => {
  test.setTimeout(120_000);
  const { join, createOrganization } = createPeople(usual, 'Halden Large');
  await createOrganization(mail('pia'), `${tag}-large`, mail('max'));
  const { page: max } = await join(mail('max'), 'Max Weber');
  const { channel, baseURL } = test.info().project.use;
  const browser = await chromium.launch({
    channel,
    args: ['--blink-settings=defaultFontSize=32'],
  });
  try {
    const page = await (
      await browser.newContext({ baseURL, storageState: await max.context().storageState() })
    ).newPage();
    await page.goto(`${home}-large/findings`);
    const cards = page.getByRole('group', { name: 'Severity' }).getByRole('button');
    await expect(cards).toHaveCount(4);
    for (const width of [1440, 1280, 860, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      const crossing = await cards.evaluateAll((all) =>
        all.flatMap((card) => {
          const edge = card.getBoundingClientRect().right;
          const texts = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
          const found: string[] = [];
          while (texts.nextNode()) {
            const text = document.createRange();
            text.selectNodeContents(texts.currentNode);
            // What is only for screen readers is in a box of one pixel.
            if (texts.currentNode.parentElement!.offsetWidth <= 1) continue;
            if (text.getBoundingClientRect().right > edge) found.push(text.toString());
          }
          return found;
        }),
      );
      expect(crossing, `crosses its card at ${width} px`).toEqual([]);
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(extra, `scrolls sideways at ${width} px`).toBeLessThanOrEqual(0);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    const above = page.getByRole('banner');
    const below = page.getByRole('navigation', { name: 'Main' });
    const heightOf = async (bar: typeof above) => (await bar.boundingBox())!.height;
    expect((await heightOf(above)) + (await heightOf(below))).toBeLessThanOrEqual(844 / 4);
    for (const bar of [above, below])
      for (const control of await bar.locator('a, button').all()) {
        const { width, height } = (await control.boundingBox())!;
        const name = await control.evaluate((it) => it.ariaLabel ?? it.textContent);
        expect(Math.min(width, height), `${name} is large enough`).toBeGreaterThanOrEqual(44);
      }
    for (const name of ['Home', 'Projects', 'Tasks', 'Findings'])
      await expect(below.getByRole('link', { name, exact: true })).toBeVisible();
    await below.getByRole('button', { name: 'More' }).click();
    for (const name of ['People', 'Audit trail', 'Settings', 'Sign out'])
      await expect(page.getByRole('menuitem', { name })).toBeVisible();
    await page.getByRole('menuitem', { name: 'People' }).click();
    await expect(title(page, 'People')).toBeVisible();
  } finally {
    await browser.close();
  }
});
