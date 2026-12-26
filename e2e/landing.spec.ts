import { expect, test, type Page } from '@playwright/test';
import { heavy, heavyCodeIn } from './helpers';

// This file is about motion, so it says itself who wants it.
test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'no-preference' }));

const scene = (page: Page) => page.locator('[data-scene]');
/**
 * A graphics card that other programs keep busy can take many seconds for the shaders. The page
 * shows its picture for that long and never stands still, so only the end of it counts here.
 */
const sceneMoves = (page: Page) =>
  expect(scene(page)).toHaveAttribute('data-scene', 'on', { timeout: 60_000 });
/** The question the page asks too. What was made for it is given back. */
const canDraw = (page: Page) =>
  page.evaluate(() => {
    const how = { failIfMajorPerformanceCaveat: true };
    const gl = document.createElement('canvas').getContext('webgl2', how);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return gl !== null;
  });
const problemsOf = (page: Page) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    const outdated = message.type() === 'warning' && /deprecated/i.test(message.text());
    if (message.type() === 'error' || outdated) problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  return problems;
};
const chapters = [
  'Plan the work',
  'See which finding blocks it',
  'Catch dates that can’t work',
  'Close it with proof',
  'What SentinelDesk won’t let anyone do',
  'Open your workspace',
];

test('the landing page tells its story at every width', async ({ page }, info) => {
  test.setTimeout(120_000);
  const problems = problemsOf(page);
  await page.goto('/');
  await expect(page).toHaveTitle(/^SentinelDesk: /);
  // A computer without a graphics card keeps the picture, and everything else is the same.
  await page.waitForTimeout(3_000);
  info.annotations.push({
    type: 'scene',
    description: (await scene(page).getAttribute('data-scene'))!,
  });
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [1200, 800],
    [860, 1100],
    [390, 844],
    [320, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => scrollTo(0, 0));
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(extra, `scrolls sideways at ${width} px`).toBeLessThanOrEqual(0);
    await page.waitForTimeout(700);
    await page.screenshot({ path: info.outputPath(`landing-${width}-0.png`) });
    for (const [i, name] of chapters.entries()) {
      const title = page.getByRole('heading', { name, level: 2 });
      await title.evaluate((h) => (h.closest('section') ?? h).scrollIntoView());
      await expect(title).toBeInViewport();
      if (width === 1366 || width === 390) {
        await page.waitForTimeout(1_500);
        await page.screenshot({ path: info.outputPath(`landing-${width}-${i + 1}.png`) });
      }
    }
  }
  expect(problems).toEqual([]);
});

test('the scene rests when it is paused or out of sight', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  test.skip(!(await canDraw(page)), 'This computer cannot draw the scene');
  await sceneMoves(page);
  await page.getByRole('button', { name: 'Pause the animation' }).click();
  await expect(scene(page)).toHaveAttribute('data-scene', 'paused');
  await page.getByRole('button', { name: 'Play the animation' }).click();
  await page.getByText('All people, projects and findings').scrollIntoViewIfNeeded();
  await expect(scene(page)).toHaveAttribute('data-scene', 'off');
  await page.evaluate(() => scrollTo(0, 0));
  await expect(scene(page)).toHaveAttribute('data-scene', 'on');
});

for (const [when, there] of [
  ['while the scene is being prepared', false],
  ['when the scene is there', true],
] as const)
  test(`nothing keeps running for someone who leaves ${when}`, async ({ page }) => {
    test.setTimeout(180_000);
    const problems = problemsOf(page);
    await page.addInitScript(() => {
      const seen = { frames: 0, contexts: [] as WebGL2RenderingContext[] };
      Object.assign(window, { seen });
      const ask = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (run) => {
        seen.frames += 1;
        return ask(run);
      };
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...how: never) {
        const context = get.apply(this, how) as WebGL2RenderingContext;
        if (how[0] === 'webgl2') seen.contexts.push(context);
        return context;
      } as typeof get;
    });
    await page.goto('/');
    const started = await page
      .waitForSelector('[data-scene] canvas', { state: 'attached', timeout: 10_000 })
      .catch(() => null);
    test.skip(!started, 'This computer cannot draw the scene');
    if (there) await sceneMoves(page);
    await page.getByRole('link', { name: 'Sign in' }).first().click();
    await expect(page.getByLabel('Email')).toBeVisible();
    await page.waitForTimeout(1_000);
    const left = () =>
      page.evaluate(() => {
        const { seen } = window as unknown as {
          seen: { frames: number; contexts: WebGL2RenderingContext[] };
        };
        const open = seen.contexts.filter((context) => context && !context.isContextLost());
        return { frames: seen.frames, open: open.length };
      });
    const before = await left();
    await page.waitForTimeout(1_000);
    expect(await left()).toEqual({ frames: before.frames, open: 0 });

    // And back again, everything moves as before.
    if (there) {
      await page.goBack();
      await sceneMoves(page);
      await page.getByRole('link', { name: 'See how it works' }).click();
      await expect(page.getByRole('heading', { name: 'Plan the work' })).toBeInViewport();
      await expect(page.getByText('Scope the Reports API').first()).toBeVisible();
    }
    expect(problems).toEqual([]);
  });

test('the scene does not depend on what the browser thinks of the network', async ({ page }) => {
  test.setTimeout(180_000);
  // It guesses that from whatever it loads, and says "3g" for minutes where nothing is slow.
  await page.addInitScript(() => {
    const { connection } = navigator as Navigator & { connection?: EventTarget };
    if (connection)
      Object.defineProperty(connection, 'effectiveType', { value: '3g', writable: true });
  });
  await page.goto('/');
  test.skip(!(await canDraw(page)), 'This computer cannot draw the scene');
  await sceneMoves(page);

  // Someone who comes back has it already, so by then not even a very slow network matters.
  await page.getByRole('link', { name: 'Sign in' }).first().click();
  await expect(page.getByLabel('Email')).toBeVisible();
  await page.evaluate(() => {
    const { connection } = navigator as Navigator & { connection?: EventTarget };
    if (connection) Object.assign(connection, { effectiveType: '2g' });
  });
  await page.goBack();
  await sceneMoves(page);
});

test('nothing moves, and no 3D is loaded, for people who turned motion off', async ({
  page,
}, info) => {
  const problems = problemsOf(page);
  const loaded: string[] = [];
  heavyCodeIn(page, (script) => loaded.push(script));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.waitForTimeout(3_000);
  await expect(scene(page)).toHaveAttribute('data-scene', 'picture');
  await page.getByRole('link', { name: 'See how it works' }).click();
  await expect(page.getByRole('heading', { name: 'Plan the work' })).toBeInViewport();
  await expect(page.getByText('Scope the Reports API').first()).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(loaded).toEqual([]);
  await page.screenshot({ path: info.outputPath('landing-still.png') });
  expect(problems).toEqual([]);
});

test('without WebGL the picture stays', async ({ page }) => {
  const problems = problemsOf(page);
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await page.waitForTimeout(3_000);
  await expect(scene(page)).toHaveAttribute('data-scene', 'picture');
  await expect(page.getByRole('button', { name: /animation/ })).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('signing in works when the 3D and the scrolling never load', async ({ page }) => {
  let refused = 0;
  await page.route('**/_next/static/**/*.js', async (route) => {
    const response = await route.fetch();
    if (!heavy.test(await response.text())) return route.fulfill({ response });
    refused += 1;
    return route.abort();
  });
  await page.goto('/');
  await expect.poll(() => refused).toBeGreaterThan(0);
  await page.getByRole('link', { name: 'Sign in' }).first().click();
  await page.getByLabel('Email').fill('mara@halden.example');
  await page.getByLabel('Password', { exact: true }).fill('not the right one');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
});

test('the sign-in page loads no 3D and no scrolling code', async ({ page }) => {
  const loaded: string[] = [];
  heavyCodeIn(page, (script) => loaded.push(script));
  await page.goto('/sign-in');
  await page.waitForTimeout(2_000);
  expect(loaded).toEqual([]);
});
